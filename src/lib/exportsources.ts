// Image sources for export, loaded in a moving window around the frame being
// rendered (instead of decoding every photo up front, which needs gigabytes
// for long videos). Each image is decoded once, pre-scaled with high-quality
// resampling to what the frame needs, and its colour grade is baked in — so
// the per-frame CSS filter (the most expensive part of a frame) disappears
// while the picture looks exactly the same.
import { Project } from '../types';
import type { DrawSource } from './render';
import { templateSources } from './compose';

export type FilterFor = (mediaId: string, src: DrawSource | null) => string;

/** Source pixels per output pixel kept after pre-scaling: covers camera moves (≤ ~1.35× zoom). */
const HEADROOM = 1.45;
/** How far back / ahead (seconds) images stay loaded. */
const BACK = 2.5, AHEAD = 6;

type AnyCanvas = OffscreenCanvas | HTMLCanvasElement;
const mkCanvas = (w: number, h: number): AnyCanvas =>
  typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });

interface Span { a: number; b: number; ids: string[] }

export class SourceWindow {
  private bmps = new Map<string, ImageBitmap>();
  private pending = new Map<string, Promise<void>>();
  private baked = new Set<string>();
  private failed = new Set<string>();
  private spans: Span[] = [];
  private clipIds: Set<string>;
  private closed = false;

  constructor(project: Project, private blobs: Map<string, Blob>, private W: number, private H: number, private filterFor?: FilterFor) {
    // image clips: shown from start to end (+ a transition into the next one)
    for (const c of project.clips) if (c.isImage) this.spans.push({ a: c.start, b: c.start + c.duration, ids: [c.media.id] });
    // templates draw the clip under their start, the next clip and their photo slots
    for (const t of project.templateInstances || []) {
      const s = templateSources(project, t);
      const ids = [s.c0, s.c1, ...s.slots].filter((x): x is string => !!x && blobs.has(x));
      if (ids.length) this.spans.push({ a: t.start, b: t.start + t.duration, ids });
    }
    this.spans.sort((x, y) => x.a - y.a);
    this.clipIds = new Set(project.clips.filter((c) => c.isImage).map((c) => c.media.id));
  }

  /** Synchronous lookup used by the renderer. */
  get = (id: string): DrawSource | null => this.bmps.get(id) || null;

  /** True when the grade is already in the pixels (the renderer must not apply it again). */
  isBaked = (id: string) => this.baked.has(id);

  private idsIn(a: number, b: number): Set<string> {
    const out = new Set<string>();
    for (const s of this.spans) {
      if (s.a > b) break;
      if (s.b >= a) s.ids.forEach((id) => out.add(id));
    }
    return out;
  }

  private load(id: string): Promise<void> {
    let p = this.pending.get(id);
    if (p) return p;
    p = this.decode(id).catch(() => { this.failed.add(id); }).finally(() => this.pending.delete(id));
    this.pending.set(id, p);
    return p;
  }

  private async decode(id: string) {
    const blob = this.blobs.get(id);
    if (!blob) { this.failed.add(id); return; }
    const full = await createImageBitmap(blob);
    let bmp = full;
    const f = Math.max(this.W / full.width, this.H / full.height) * HEADROOM;
    if (f < 1) {
      try {
        bmp = await createImageBitmap(full, { resizeWidth: Math.max(2, Math.round(full.width * f)), resizeHeight: Math.max(2, Math.round(full.height * f)), resizeQuality: 'high' } as ImageBitmapOptions);
        full.close();
      } catch { bmp = full; }
    }
    // bake the colour grade (only for pictures on the timeline; template-only uploads stay as they are)
    const filter = this.filterFor && this.clipIds.has(id) ? this.filterFor(id, bmp) : 'none';
    if (filter && filter !== 'none') {
      const cv = mkCanvas(bmp.width, bmp.height);
      const g = (cv as any).getContext('2d') as OffscreenCanvasRenderingContext2D;
      g.filter = filter;
      g.drawImage(bmp, 0, 0);
      const out = 'transferToImageBitmap' in cv ? (cv as OffscreenCanvas).transferToImageBitmap() : await createImageBitmap(cv as HTMLCanvasElement);
      bmp.close();
      bmp = out;
      this.baked.add(id);
    }
    if (this.closed) { bmp.close(); return; }
    this.bmps.set(id, bmp);
  }

  /**
   * Make sure everything the frame at `t` draws is decoded; start decoding what
   * comes next; free what is behind. Returns undefined when nothing to wait for.
   */
  ensure(t: number): Promise<void> | undefined {
    const need = this.idsIn(t - 1.6, t + 0.05);
    const ahead = this.idsIn(t, t + AHEAD);
    const keep = this.idsIn(t - BACK, t + AHEAD);
    for (const [id, b] of this.bmps) if (!keep.has(id)) { b.close(); this.bmps.delete(id); this.baked.delete(id); }
    let started = 0;
    for (const id of ahead) {
      if (this.bmps.has(id) || this.pending.has(id) || this.failed.has(id)) continue;
      if (started++ >= 2 && !need.has(id)) continue; // a few at a time
      this.load(id);
    }
    const wait: Promise<void>[] = [];
    for (const id of need) if (!this.bmps.has(id) && !this.failed.has(id)) wait.push(this.load(id));
    return wait.length ? Promise.all(wait).then(() => undefined) : undefined;
  }

  close() {
    this.closed = true;
    this.bmps.forEach((b) => b.close());
    this.bmps.clear();
  }
}
