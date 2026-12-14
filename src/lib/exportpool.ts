// Parallel frame rendering for export: N workers each draw chunks of frames;
// frames come back in any order and are handed to the encoder strictly in
// order. Work is handed out as workers free up (fast workers do more), and
// only a few chunks run ahead of the encoder so memory stays bounded.
// Pictures are decoded once on this thread (SharedDecoder) and copied to the
// workers. Frames showing a video clip are drawn by the main thread: next()
// returns null for those.
import { CaptionStyleDef, Project } from '../types';
import { SharedDecoder } from './exportsources';
import RenderWorker from './exportworker?worker&inline';

type Frame = VideoFrame | Uint8Array;

export function canRenderInParallel(project: Project): boolean {
  return typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && typeof VideoFrame !== 'undefined'
    && project.clips.some((c) => c.isImage);
}

/** Worker count: leave a core for the encoder and the app; at most 4 (memory). */
export function workerCount(): number {
  const hc = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 4;
  return Math.max(1, Math.min(6, hc <= 4 ? hc - 1 : hc - 2));
}

/**
 * 1 = frame must be drawn on the main thread (a video clip is on screen, or
 * being transitioned from, or a template draws from a video).
 */
export function mainThreadMask(project: Project, total: number, fps: number, toSrc: (t: number) => number): Uint8Array {
  const mask = new Uint8Array(total);
  const clips = [...project.clips].sort((a, b) => a.start - b.start);
  if (clips.every((c) => c.isImage)) return mask;
  const vids = new Set(clips.filter((c) => !c.isImage).map((c) => c.media.id));
  const tplVideo = (project.templateInstances || []).filter((t) => {
    const ci = clips.findIndex((c) => t.start >= c.start && t.start < c.start + c.duration);
    const c0 = ci >= 0 ? clips[ci].media.id : null;
    let c1: string | null = null;
    if (ci >= 0) for (let k = ci + 1; k < clips.length; k++) if (clips[k].media.id !== c0) { c1 = clips[k].media.id; break; }
    return (c0 && vids.has(c0)) || (c1 && vids.has(c1));
  });
  let k = 0;
  for (let i = 0; i < total; i++) {
    const t = toSrc(i / fps);
    while (k < clips.length - 1 && clips[k].start + clips[k].duration <= t) k++;
    const c = clips[k];
    const prev = k > 0 ? clips[k - 1] : null;
    if (!c.isImage || (prev && !prev.isImage && t - c.start < 1.6) || tplVideo.some((x) => t >= x.start && t < x.start + x.duration)) mask[i] = 1;
  }
  return mask;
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
  private decoder: SharedDecoder | null = null;
  private mask: Uint8Array = new Uint8Array(0);

  constructor(private total: number, private chunk = 8) {}

  /** what the workers reported (GPU or CPU drawing, GPU YUV, graphics chip name) */
  info: { render: 'gpu' | 'cpu'; gpuYuv: boolean; renderer: string; software: boolean | null } | null = null;
  /** summed worker time (ms) for picture waits, drawing and YUV conversion, and frames drawn */
  stats = { src: 0, draw: 0, convert: 0, n: 0, snap: 0, copy: 0, conv: 0 };

  async start(n: number, init: { project: Project; presets: CaptionStyleDef[]; decoder: SharedDecoder; W: number; H: number; fps: number; mask: Uint8Array; output?: 'videoframe' | 'i420'; render?: 'gpu' | 'cpu'; tintsBaked?: boolean; profileFlush?: boolean }) {
    this.decoder = init.decoder;
    this.mask = init.mask;
    const { decoder, ...rest } = init;
    void decoder;
    const ready: Promise<void>[] = [];
    for (let k = 0; k < n; k++) {
      const w: Worker = new RenderWorker();
      this.workers.push(w);
      ready.push(new Promise<void>((res, rej) => {
        w.onmessage = (e) => {
          const m = e.data;
          if (m.type === 'ready') { if (m.info) this.info = m.info; this.idle.push(w); res(); }
          else if (m.type === 'frame') this.deliver(m.i, m.frame);
          else if (m.type === 'need') this.serve(w, m.id, m.req);
          else if (m.type === 'done') { if (m.stats) { for (const k of ['src', 'draw', 'convert', 'n', 'snap', 'copy', 'conv'] as const) this.stats[k] += m.stats[k] || 0; if (m.stats.slow?.length) { const g = globalThis as { __acSlow?: [number, number, number][] }; (g.__acSlow ||= []).push(...m.stats.slow); } } this.idle.push(w); this.pump(); }
          else if (m.type === 'error') { const err = new Error(m.message); this.fail(err); rej(err); }
        };
        w.onerror = (ev) => { const err = new Error(ev.message || 'render worker failed'); this.fail(err); rej(err); };
      }));
      w.postMessage({ type: 'init', ...rest });
    }
    await Promise.all(ready);
    this.pump();
  }

  /** A worker needs a picture: decode once here, send it a copy. */
  private async serve(w: Worker, id: string, req: number) {
    const d = this.decoder ? await this.decoder.get(id) : null;
    try { w.postMessage({ type: 'bitmap', req, bmp: d?.bmp ?? null, baked: !!d?.baked }); }
    catch { w.postMessage({ type: 'bitmap', req, bmp: null, baked: false }); }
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

  /** Frame i (in order), or null when the main thread must draw it. Rejects if a worker failed. */
  next(i: number): Promise<Frame | null> {
    if (this.error) return Promise.reject(this.error);
    this.needed = i;
    this.pump();
    if (this.mask[i]) return Promise.resolve(null);
    const f = this.frames.get(i);
    if (f) { this.frames.delete(i); return Promise.resolve(f); }
    return new Promise<Frame>((res, rej) => {
      this.waiters.set(i, res);
      this.onError = rej;
    });
  }

  dispose() {
    for (const w of this.workers) { try { w.postMessage({ type: 'close' }); } catch { /* gone */ } setTimeout(() => w.terminate(), 2000); }
    this.frames.forEach((f) => { if (!(f instanceof Uint8Array)) f.close(); });
    this.frames.clear();
    this.workers = []; this.idle = [];
  }
}
