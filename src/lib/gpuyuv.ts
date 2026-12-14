// RGBA → I420 (BT.709, limited range) on the graphics chip.
//
// The finished frame (a GPU 2D canvas) is copied into a WebGL2 texture, a
// shader writes the Y, U and V planes packed 4 bytes per pixel into a small
// render target (W/4 × 1.5H), and one readPixels hands back exactly the I420
// bytes FFmpeg wants — 3 MB per 1080p frame instead of 8 MB of RGBA, and no
// per-pixel JavaScript on the CPU. Same numbers as rgbaToI420 (yuv.ts).

const VS = `#version 300 es
void main() {
  // one triangle covering the whole target
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(p, 0.0, 1.0);
}`;

const FS = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D src;
uniform ivec2 size; // W, H of the frame
out vec4 o;
const vec3 KY = vec3(0.2126, 0.7152, 0.0722);
vec3 px(int x, int y) { return texelFetch(src, ivec2(x, y), 0).rgb; }
float yOf(vec3 c) { return (16.0 + 219.0 * dot(c, KY)) / 255.0; }
float chroma(int b, int W, bool v) {
  int hw = W / 2;
  int ux = b - (b / hw) * hw, uy = b / hw;
  vec3 a = (px(2 * ux, 2 * uy) + px(2 * ux + 1, 2 * uy) + px(2 * ux, 2 * uy + 1) + px(2 * ux + 1, 2 * uy + 1)) * 0.25;
  float y = dot(a, KY);
  return v ? (128.0 + 224.0 * (a.r - y) / 1.5748) / 255.0 : (128.0 + 224.0 * (a.b - y) / 1.8556) / 255.0;
}
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  int W = size.x, H = size.y;
  if (c.y < H) {
    int x = 4 * c.x;
    o = vec4(yOf(px(x, c.y)), yOf(px(x + 1, c.y)), yOf(px(x + 2, c.y)), yOf(px(x + 3, c.y)));
  } else {
    int r = c.y - H;
    int q = H / 4;
    bool v = r >= q;
    if (v) r -= q;
    int off = r * W + 4 * c.x;
    o = vec4(chroma(off, W, v), chroma(off + 1, W, v), chroma(off + 2, W, v), chroma(off + 3, W, v));
  }
}`;

export class GpuYuv {
  private gl: WebGL2RenderingContext;
  private tex: WebGLTexture;
  private out: Uint8Array;
  readonly renderer: string;

  private constructor(private W: number, private H: number, gl: WebGL2RenderingContext, renderer: string) {
    this.gl = gl;
    this.renderer = renderer;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link');
    gl.useProgram(prog);
    gl.uniform2i(gl.getUniformLocation(prog, 'size'), W, H);
    gl.uniform1i(gl.getUniformLocation(prog, 'src'), 0);
    this.tex = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.PACK_ALIGNMENT, 1);
    gl.viewport(0, 0, W / 4, (H * 3) / 2);
    this.out = new Uint8Array((W * H * 3) / 2);
  }

  /** null when this machine / size can't do it (no WebGL2, odd size…). */
  static create(W: number, H: number): GpuYuv | null {
    if (W % 8 || H % 4 || typeof OffscreenCanvas === 'undefined') return null;
    try {
      const cv = new OffscreenCanvas(W / 4, (H * 3) / 2);
      const gl = cv.getContext('webgl2', { antialias: false, depth: false, stencil: false, alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' }) as WebGL2RenderingContext | null;
      if (!gl) return null;
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const renderer = String(gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
      return new GpuYuv(W, H, gl, renderer);
    } catch {
      return null;
    }
  }

  /** True when WebGL runs in software (no real graphics chip) — the CPU path is then better. */
  get software(): boolean {
    return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(this.renderer);
  }

  // ── pipelined read-back: the graphics chip converts frame N while the
  // CPU already builds frame N+1; the bytes are collected one frame later.
  private ring: { pbo: WebGLBuffer; sync: WebGLSync | null }[] = [];
  private head = 0;
  private queued = 0;

  /** Start converting the frame on `src` (non-blocking). Collect it later with `collect()`. */
  submit(src: OffscreenCanvas | HTMLCanvasElement | ImageBitmap): void {
    const gl = this.gl;
    if (!this.ring.length) {
      for (let k = 0; k < 3; k++) {
        const pbo = gl.createBuffer()!;
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo);
        gl.bufferData(gl.PIXEL_PACK_BUFFER, this.out.length, gl.STREAM_READ);
        this.ring.push({ pbo, sync: null });
      }
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    }
    const slot = this.ring[(this.head + this.queued) % this.ring.length];
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src as TexImageSource);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, slot.pbo);
    gl.readPixels(0, 0, this.W / 4, (this.H * 3) / 2, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    slot.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    this.queued++;
  }

  /** Frames submitted but not collected yet. */
  get pending(): number { return this.queued; }

  /** The oldest submitted frame's I420 bytes (waits for the graphics chip if needed). */
  async collect(): Promise<Uint8Array> {
    const gl = this.gl;
    const slot = this.ring[this.head];
    if (slot.sync) {
      // poll without blocking the page; usually already done
      for (let n = 0; n < 2000; n++) {
        const st = gl.clientWaitSync(slot.sync, 0, 0);
        if (st === gl.ALREADY_SIGNALED || st === gl.CONDITION_SATISFIED || st === gl.WAIT_FAILED) break;
        await new Promise<void>((r) => setTimeout(r, n < 20 ? 0 : 1));
      }
      gl.deleteSync(slot.sync); slot.sync = null;
    }
    const buf = new Uint8Array(this.out.length);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, slot.pbo);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, buf);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    this.head = (this.head + 1) % this.ring.length;
    this.queued--;
    return buf;
  }

  /** Free the graphics-chip resources. */
  dispose() {
    const gl = this.gl;
    for (const r of this.ring) { if (r.sync) gl.deleteSync(r.sync); gl.deleteBuffer(r.pbo); }
    this.ring = [];
    gl.deleteTexture(this.tex);
    (gl.getExtension('WEBGL_lose_context') as { loseContext(): void } | null)?.loseContext();
  }

  /** I420 bytes of the frame drawn on `src` (a fresh buffer the caller may transfer). */
  convert(src: OffscreenCanvas | HTMLCanvasElement | ImageBitmap): Uint8Array {
    const gl = this.gl;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src as TexImageSource);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const buf = new Uint8Array(this.out.length);
    gl.readPixels(0, 0, this.W / 4, (this.H * 3) / 2, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    return buf;
  }
}
