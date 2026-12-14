// RGBA / BGRA → YUV 4:2:0 (I420), BT.709 limited range — the standard for HD video.
// Runs in the render workers (or the main thread) so the FFmpeg encoder gets
// ready-to-encode frames (3 MB instead of 8 MB per 1080p frame).
//
// Speed: pixels are read as 32-bit words and each 2×2 block is converted in
// one pass (4 Y + 1 U + 1 V), ~1.7× faster than the per-byte version, with
// bit-identical output. Frames are read back from the canvas with
// VideoFrame.copyTo (≈1 ms at 1080p) instead of getImageData (≈7 ms), which
// also skips the un-premultiply step (the canvas is opaque).

// Fixed-point (×65536) BT.709 limited-range coefficients.
const YR = 11966, YG = 40254, YB = 4064;     // 0.18259 0.61423 0.06201
const UR = -6596, UG = -22189, UB = 28785;   // -0.10064 -0.33857 0.43922
const VR = 28785, VG = -26145, VB = -2639;   // 0.43922 -0.39895 -0.04027
const Y0 = 16 * 65536 + 32768, C0 = 128 * 65536 + 32768;

/** Size of one I420 frame in bytes. */
export const i420Size = (W: number, H: number) => W * H + 2 * ((W >> 1) * (H >> 1));

/**
 * Convert 32-bit pixels (W×H, W and H even) to I420. `bgra` = byte order B,G,R,A
 * (what VideoFrame gives on most systems), else R,G,B,A (getImageData).
 */
export function pixelsToI420(bytes: Uint8Array | Uint8ClampedArray, W: number, H: number, bgra: boolean, out = new Uint8Array(i420Size(W, H))): Uint8Array {
  const px = new Uint32Array(bytes.buffer, bytes.byteOffset, W * H);
  const cw = W >> 1, uOff = W * H, vOff = uOff + cw * (H >> 1);
  // little-endian word: byte0 | byte1<<8 | byte2<<16
  const rs = bgra ? 16 : 0, bs = bgra ? 0 : 16;
  for (let y = 0; y < H; y += 2) {
    let i0 = y * W, i1 = i0 + W, o = (y >> 1) * cw;
    for (let x = 0; x < W; x += 2, i0 += 2, i1 += 2, o++) {
      const a = px[i0], b = px[i0 + 1], c = px[i1], d = px[i1 + 1];
      const ar = (a >>> rs) & 255, ag = (a >>> 8) & 255, ab = (a >>> bs) & 255;
      const br = (b >>> rs) & 255, bg = (b >>> 8) & 255, bb = (b >>> bs) & 255;
      const cr = (c >>> rs) & 255, cg = (c >>> 8) & 255, cb = (c >>> bs) & 255;
      const dr = (d >>> rs) & 255, dg = (d >>> 8) & 255, db = (d >>> bs) & 255;
      out[i0] = (Y0 + YR * ar + YG * ag + YB * ab) >> 16;
      out[i0 + 1] = (Y0 + YR * br + YG * bg + YB * bb) >> 16;
      out[i1] = (Y0 + YR * cr + YG * cg + YB * cb) >> 16;
      out[i1 + 1] = (Y0 + YR * dr + YG * dg + YB * db) >> 16;
      const r = (ar + br + cr + dr) >> 2, g = (ag + bg + cg + dg) >> 2, bl = (ab + bb + cb + db) >> 2;
      out[uOff + o] = (C0 + UR * r + UG * g + UB * bl) >> 16;
      out[vOff + o] = (C0 + VR * r + VG * g + VB * bl) >> 16;
    }
  }
  return out;
}

/** Convert an RGBA buffer (W×H, W and H even) to a new I420 buffer. */
export function rgbaToI420(rgba: Uint8ClampedArray | Uint8Array, W: number, H: number): Uint8Array {
  return pixelsToI420(rgba, W, H, false);
}

/**
 * Read an opaque canvas back and convert it to I420. Uses VideoFrame.copyTo
 * where available (fast, no un-premultiply), else getImageData.
 * `scratch` is a reusable W×H×4 buffer.
 */
/** Optional fine timers (ms): canvas flush + snapshot, copy, colour conversion. */
export const readStats = { snap: 0, copy: 0, conv: 0 };

export function canvasToI420(canvas: OffscreenCanvas | HTMLCanvasElement, ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D, W: number, H: number, scratch?: { buf: Uint8Array | null }): Uint8Array {
  if (typeof VideoFrame !== 'undefined') {
    let f: VideoFrame | null = null;
    try {
      let t = performance.now();
      f = new VideoFrame(canvas, { timestamp: 0 });
      let n = performance.now(); readStats.snap += n - t; t = n;
      const fmt = f.format;
      if ((fmt === 'BGRA' || fmt === 'BGRX' || fmt === 'RGBA' || fmt === 'RGBX') && f.codedWidth === W && f.codedHeight === H) {
        const need = W * H * 4;
        let buf = scratch?.buf;
        if (!buf || buf.length !== need) { buf = new Uint8Array(need); if (scratch) scratch.buf = buf; }
        f.copyTo(buf, { layout: [{ offset: 0, stride: W * 4 }] });
        n = performance.now(); readStats.copy += n - t; t = n;
        const out = pixelsToI420(buf, W, H, fmt === 'BGRA' || fmt === 'BGRX');
        readStats.conv += performance.now() - t;
        return out;
      }
    } catch { /* fall through */ } finally { f?.close(); }
  }
  return pixelsToI420(ctx.getImageData(0, 0, W, H).data, W, H, false);
}
