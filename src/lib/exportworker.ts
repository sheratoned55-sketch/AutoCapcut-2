// Export render worker: draws a share of the video's frames on its own CPU
// core with exactly the same compositor as the preview, and hands finished
// frames (VideoFrame, zero-copy transfer) back to the encoder.
import { CaptionStyleDef, Project } from '../types';
import { composeProject, buildRenderCtx } from './compose';
import { renderTimelineFrame } from './render';
import { SourceWindow } from './exportsources';

interface Init { type: 'init'; project: Project; presets: CaptionStyleDef[]; blobs: Map<string, Blob>; W: number; H: number; fps: number }
interface Render { type: 'render'; chunk: number; from: number; to: number }

let st: null | { win: SourceWindow; ctx: OffscreenCanvasRenderingContext2D; canvas: OffscreenCanvas; rc: ReturnType<typeof buildRenderCtx>; fps: number; remap: ((t: number) => number) | null } = null;
const post = (m: unknown, t?: Transferable[]) => (self as unknown as Worker).postMessage(m, t || []);

self.onmessage = async (e: MessageEvent<Init | Render | { type: 'close' }>) => {
  const m = e.data;
  try {
    if (m.type === 'init') {
      const comp = composeProject(m.project, m.presets);
      const win = new SourceWindow(m.project, m.blobs, m.W, m.H, comp.hooks.filterFor);
      const rc = buildRenderCtx(m.project, comp, win.get, m.W, m.H);
      const orig = rc.filterFor;
      rc.filterFor = orig ? (id, src) => (win.isBaked(id) ? 'none' : orig(id, src)) : undefined;
      const canvas = new OffscreenCanvas(m.W, m.H);
      const ctx = canvas.getContext('2d', { alpha: false }) as OffscreenCanvasRenderingContext2D;
      // photos are already resampled once with the best filter; per-frame bilinear + mipmaps is sharp and twice as fast
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'medium';
      st = { win, ctx, canvas, rc, fps: m.fps, remap: comp.remap.identity ? null : (t) => comp.remap.outToSrc(t) };
      post({ type: 'ready' });
    } else if (m.type === 'render' && st) {
      const s = st;
      const dur = Math.round(1_000_000 / s.fps);
      for (let i = m.from; i < m.to; i++) {
        const time = s.remap ? s.remap(i / s.fps) : i / s.fps;
        const p = s.win.ensure(time);
        if (p) await p;
        renderTimelineFrame(s.ctx, time, s.rc);
        const frame = new VideoFrame(s.canvas, { timestamp: Math.round((i * 1_000_000) / s.fps), duration: dur });
        post({ type: 'frame', i, frame }, [frame as unknown as Transferable]);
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
