// Export render worker: draws a share of the video's frames on its own CPU
// core with exactly the same compositor as the preview, and hands finished
// frames (VideoFrame, zero-copy transfer) back to the encoder. Pictures come
// ready-decoded (and colour graded) from the main thread's SharedDecoder.
// Frames that show a video clip are left to the main thread (`mask`).
import { CaptionStyleDef, Project } from '../types';
import { composeProject, buildRenderCtx } from './compose';
import { renderTimelineFrame } from './render';
import { Decoded, SourceWindow } from './exportsources';
import { rgbaToI420 } from './yuv';

interface Init { type: 'init'; project: Project; presets: CaptionStyleDef[]; W: number; H: number; fps: number; mask: Uint8Array; output?: 'videoframe' | 'i420' }
interface Render { type: 'render'; chunk: number; from: number; to: number }
interface Bitmap { type: 'bitmap'; req: number; bmp: ImageBitmap | null; baked: boolean }

let st: null | { win: SourceWindow; ctx: OffscreenCanvasRenderingContext2D; canvas: OffscreenCanvas; rc: ReturnType<typeof buildRenderCtx>; fps: number; mask: Uint8Array; remap: ((t: number) => number) | null; i420: boolean; W: number; H: number } = null;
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
      const comp = composeProject(m.project, m.presets);
      const win = new SourceWindow(m.project, new Map(), m.W, m.H, comp.hooks.filterFor, fetchRemote);
      const rc = buildRenderCtx(m.project, comp, win.get, m.W, m.H);
      const orig = rc.filterFor;
      rc.filterFor = orig ? (id, src) => (win.isBaked(id) ? 'none' : orig(id, src)) : undefined;
      const canvas = new OffscreenCanvas(m.W, m.H);
      // CPU drawing (willReadFrequently): every worker uses its own core, and
      // frames need no slow copy back from the graphics chip.
      const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true }) as OffscreenCanvasRenderingContext2D;
      // photos are already resampled once with the best filter; per-frame bilinear + mipmaps is sharp and twice as fast
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'medium';
      st = { win, ctx, canvas, rc, fps: m.fps, mask: m.mask, remap: comp.remap.identity ? null : (t) => comp.remap.outToSrc(t), i420: m.output === 'i420', W: m.W, H: m.H };
      post({ type: 'ready' });
    } else if (m.type === 'render' && st) {
      const s = st;
      const dur = Math.round(1_000_000 / s.fps);
      for (let i = m.from; i < m.to; i++) {
        if (s.mask[i]) continue; // a video clip is on screen: the main thread draws this one
        const time = s.remap ? s.remap(i / s.fps) : i / s.fps;
        const p = s.win.ensure(time);
        if (p) await p;
        renderTimelineFrame(s.ctx, time, s.rc);
        if (s.i420) {
          // ready-to-encode YUV for FFmpeg (zero-copy hand-over)
          const yuv = rgbaToI420(s.ctx.getImageData(0, 0, s.W, s.H).data, s.W, s.H);
          post({ type: 'frame', i, frame: yuv }, [yuv.buffer]);
        } else {
          const frame = new VideoFrame(s.canvas, { timestamp: Math.round((i * 1_000_000) / s.fps), duration: dur });
          post({ type: 'frame', i, frame }, [frame as unknown as Transferable]);
        }
      }
      post({ type: 'done', chunk: m.chunk });
    } else if (m.type === 'close') {
      st?.win.close(); st = null;
      self.close();
    }
  } catch (err) {
    post({ type: 'error', message: (err as Error)?.message || String(err) });
  }
};
