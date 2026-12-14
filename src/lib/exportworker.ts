// Export render worker: draws a share of the video's frames on its own CPU
// core with exactly the same compositor as the preview, and hands finished
// frames (VideoFrame, zero-copy transfer) back to the encoder. Pictures come
// ready-decoded (and colour graded) from the main thread's SharedDecoder.
// Frames that show a video clip are left to the main thread (`mask`).
import { CaptionStyleDef, Project } from '../types';
import { composeProject, buildRenderCtx } from './compose';
import { renderTimelineFrame } from './render';
import { Decoded, SourceWindow } from './exportsources';
import { canvasToI420, readStats } from './yuv';
import { GpuYuv } from './gpuyuv';

interface Init { type: 'init'; project: Project; presets: CaptionStyleDef[]; W: number; H: number; fps: number; mask: Uint8Array; output?: 'videoframe' | 'i420'; render?: 'gpu' | 'cpu'; tintsBaked?: boolean; profileFlush?: boolean }
interface Render { type: 'render'; chunk: number; from: number; to: number }
interface Bitmap { type: 'bitmap'; req: number; bmp: ImageBitmap | null; baked: boolean }

let st: null | { win: SourceWindow; ctx: OffscreenCanvasRenderingContext2D; canvas: OffscreenCanvas; rc: ReturnType<typeof buildRenderCtx>; fps: number; mask: Uint8Array; remap: ((t: number) => number) | null; i420: boolean; W: number; H: number; yuv: GpuYuv | null; scratch: { buf: Uint8Array | null }; flush: boolean } = null;
const post = (m: unknown, t?: Transferable[]) => (self as unknown as Worker).postMessage(m, t || []);

// picture requests to the main thread
let reqId = 0;
const waiting = new Map<number, (d: Decoded | null) => void>();
const fetchRemote = (id: string) => new Promise<Decoded | null>((res) => {
  const req = ++reqId;
  waiting.set(req, res);
  post({ type: 'need', id, req });
});

self.onmessage = async (e: MessageEvent<Init | Render | Bitmap | { type: 'close' }>) => {
  const m = e.data;
  try {
    if (m.type === 'bitmap') {
      const r = waiting.get(m.req);
      waiting.delete(m.req);
      r?.(m.bmp ? { bmp: m.bmp, baked: m.baked } : null);
    } else if (m.type === 'init') {
      // CPU drawing: the colour layers of the grade are already baked into each picture
      const project = m.tintsBaked ? { ...m.project, grade: { ...(m.project.grade || {}), tintsBaked: true } as Project['grade'] } : m.project;
      const comp = composeProject(project, m.presets);
      const win = new SourceWindow(project, new Map(), m.W, m.H, comp.hooks.filterFor, fetchRemote);
      const rc = buildRenderCtx(project, comp, win.get, m.W, m.H);
      const orig = rc.filterFor;
      rc.filterFor = orig ? (id, src) => (win.isBaked(id) ? 'none' : orig(id, src)) : undefined;
      const canvas = new OffscreenCanvas(m.W, m.H);
      // 'gpu': the frame is drawn by the graphics chip (fast blends, shadows,
      // gradients) and converted to YUV there too; only 3 MB come back.
      // 'cpu': drawn in software, every worker on its own core (machines
      // whose graphics chip is missing, blocked or slower than the CPU).
      const gpu = m.render === 'gpu';
      const yuv = gpu && m.output === 'i420' ? GpuYuv.create(m.W, m.H) : null;
      const ctx = canvas.getContext('2d', gpu ? { alpha: false } : { alpha: false, willReadFrequently: true }) as OffscreenCanvasRenderingContext2D;
      // photos are already resampled once with the best filter; per-frame bilinear + mipmaps is sharp and twice as fast
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'medium';
      st = { win, ctx, canvas, rc, fps: m.fps, mask: m.mask, remap: comp.remap.identity ? null : (t) => comp.remap.outToSrc(t), i420: m.output === 'i420', W: m.W, H: m.H, yuv, scratch: { buf: null }, flush: !!m.profileFlush };
      post({ type: 'ready', info: { render: gpu ? 'gpu' : 'cpu', gpuYuv: !!yuv, renderer: yuv?.renderer || '', software: yuv ? yuv.software : null } });
    } else if (m.type === 'render' && st) {
      const s = st;
      const dur = Math.round(1_000_000 / s.fps);
      const st2 = { src: 0, draw: 0, convert: 0, n: 0, snap: 0, copy: 0, conv: 0, slow: [] as [number, number, number][] };
      for (let i = m.from; i < m.to; i++) {
        if (s.mask[i]) continue; // a video clip is on screen: the main thread draws this one
        const time = s.remap ? s.remap(i / s.fps) : i / s.fps;
        let a = performance.now();
        const p = s.win.ensure(time);
        if (p) await p;
        let b = performance.now(); st2.src += b - a; a = b;
        renderTimelineFrame(s.ctx, time, s.rc);
        // diagnostic only: force the deferred drawing to finish here so its cost is counted as drawing
        if (s.flush) s.ctx.getImageData(0, 0, 1, 1);
        b = performance.now(); st2.draw += b - a; if (s.flush) st2.slow.push([b - a, time, i - m.from]); a = b; st2.n++;
        if (s.i420) {
          // ready-to-encode YUV for FFmpeg (zero-copy hand-over)
          const yuv = s.yuv ? s.yuv.convert(s.canvas) : canvasToI420(s.canvas, s.ctx, s.W, s.H, s.scratch);
          st2.convert += performance.now() - a;
          post({ type: 'frame', i, frame: yuv }, [yuv.buffer]);
        } else {
          const frame = new VideoFrame(s.canvas, { timestamp: Math.round((i * 1_000_000) / s.fps), duration: dur });
          post({ type: 'frame', i, frame }, [frame as unknown as Transferable]);
        }
      }
      st2.snap = readStats.snap; st2.copy = readStats.copy; st2.conv = readStats.conv;
      readStats.snap = readStats.copy = readStats.conv = 0;
      post({ type: 'done', chunk: m.chunk, stats: st2 });
    } else if (m.type === 'close') {
      st?.win.close(); st = null;
      self.close();
    }
  } catch (err) {
    post({ type: 'error', message: (err as Error)?.message || String(err) });
  }
};
