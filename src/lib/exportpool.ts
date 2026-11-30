// Parallel frame rendering for export: N workers each draw chunks of frames;
// frames come back in any order and are handed to the encoder strictly in
// order. Work is handed out as workers free up (fast workers do more), and
// only a few chunks run ahead of the encoder so memory stays bounded.
import { CaptionStyleDef, Project } from '../types';
import RenderWorker from './exportworker?worker&inline';

type Frame = VideoFrame;

export function canRenderInParallel(project: Project): boolean {
  return typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && typeof VideoFrame !== 'undefined'
    && project.clips.length > 0 && project.clips.every((c) => c.isImage);
}

/** Worker count: leave a core for the encoder and the app. */
export function workerCount(): number {
  const hc = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 4;
  // up to 4 cores: all but one draw; more cores: leave two for the encoder + app
  return Math.max(1, Math.min(6, hc <= 4 ? hc - 1 : hc - 2));
}

export class FramePool {
  private workers: Worker[] = [];
  private idle: Worker[] = [];
  private frames = new Map<number, Frame>();
  private waiters = new Map<number, (f: Frame) => void>();
  private nextChunk = 0;
  private needed = 0;
  private error: Error | null = null;
  private onError: ((e: Error) => void) | null = null;

  constructor(private total: number, private chunk = 8) {}

  async start(n: number, init: { project: Project; presets: CaptionStyleDef[]; blobs: Map<string, Blob>; W: number; H: number; fps: number }) {
    const ready: Promise<void>[] = [];
    for (let k = 0; k < n; k++) {
      const w: Worker = new RenderWorker();
      this.workers.push(w);
      ready.push(new Promise<void>((res, rej) => {
        w.onmessage = (e) => {
          const m = e.data;
          if (m.type === 'ready') { this.idle.push(w); res(); }
          else if (m.type === 'frame') this.deliver(m.i, m.frame);
          else if (m.type === 'done') { this.idle.push(w); this.pump(); }
          else if (m.type === 'error') { const err = new Error(m.message); this.fail(err); rej(err); }
        };
        w.onerror = (ev) => { const err = new Error(ev.message || 'render worker failed'); this.fail(err); rej(err); };
      }));
      w.postMessage({ type: 'init', ...init });
    }
    await Promise.all(ready);
    this.pump();
  }

  private fail(e: Error) {
    if (this.error) return;
    this.error = e;
    this.onError?.(e);
  }

  private deliver(i: number, f: Frame) {
    const w = this.waiters.get(i);
    if (w) { this.waiters.delete(i); w(f); } else this.frames.set(i, f);
  }

  /** Hand chunks to idle workers: one in flight per worker plus two spare, so memory stays bounded. */
  private pump() {
    const limit = Math.floor(this.needed / this.chunk) + this.workers.length + 2;
    while (this.idle.length && this.nextChunk * this.chunk < this.total && this.nextChunk <= limit) {
      const w = this.idle.shift()!;
      const c = this.nextChunk++;
      w.postMessage({ type: 'render', chunk: c, from: c * this.chunk, to: Math.min(this.total, (c + 1) * this.chunk) });
    }
  }

  /** Frame i (in order). Rejects if a worker failed. */
  next(i: number): Promise<Frame> {
    if (this.error) return Promise.reject(this.error);
    this.needed = i;
    this.pump();
    const f = this.frames.get(i);
    if (f) { this.frames.delete(i); return Promise.resolve(f); }
    return new Promise<Frame>((res, rej) => {
      this.waiters.set(i, res);
      this.onError = rej;
    });
  }

  dispose() {
    for (const w of this.workers) { try { w.postMessage({ type: 'close' }); } catch { /* gone */ } setTimeout(() => w.terminate(), 2000); }
    this.frames.forEach((f) => f.close());
    this.frames.clear();
    this.workers = []; this.idle = [];
  }
}
