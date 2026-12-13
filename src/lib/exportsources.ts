// Image sources for export, loaded in a moving window around the frame being
// rendered (instead of decoding every photo up front, which needs gigabytes
// for long videos). Each image is decoded ONCE (SharedDecoder, on the main
// thread), pre-scaled with high-quality resampling to what the frame needs,
// and its colour grade is baked in — so the per-frame CSS filter (the most
// expensive part of a frame) disappears while the picture looks the same.
// Render workers receive copies of the finished bitmaps instead of each
// decoding every photo again.
import { Project } from '../types';
import type { DrawSource } from './render';
import { drawGradeTints } from './fx';
import type { GradePresetId } from '../types';
import { templateSources } from './compose';

export type FilterFor = (mediaId: string, src: DrawSource | null) => string;
export interface Decoded { bmp: ImageBitmap; baked: boolean }
export type RemoteFetch = (id: string) => Promise<Decoded | null>;

/** Source pixels per output pixel kept after pre-scaling: covers camera moves (≤ ~1.35× zoom). */
const HEADROOM = 1.45;
/** How far back / ahead (seconds) images stay loaded in a render window. */
const BACK = 2, AHEAD = 4;

type AnyCanvas = OffscreenCanvas | HTMLCanvasElement;
const mkCanvas = (w: number, h: number): AnyCanvas =>
  typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });

/** Ids of video clips (never decoded as pictures). */
export function videoIds(project: Project): Set<string> {
  return new Set(project.clips.filter((c) => !c.isImage).map((c) => c.media.id));
}

/** Decode, pre-scale (high quality) and optionally bake a colour filter into one picture. */
export async function decodeImage(blob: Blob, W: number, H: number, filterOf?: (bmp: ImageBitmap) => string, tint?: { preset: GradePresetId; intensity: number } | null): Promise<Decoded> {
  const full = await createImageBitmap(blob);
  let bmp = full;
  const f = Math.max(W / full.width, H / full.height) * HEADROOM;
  if (f < 1) {
    try {
      bmp = await createImageBitmap(full, { resizeWidth: Math.max(2, Math.round(full.width * f)), resizeHeight: Math.max(2, Math.round(full.height * f)), resizeQuality: 'high' } as ImageBitmapOptions);
      full.close();
    } catch { bmp = full; }
  }
  // Always finish on a CPU canvas (willReadFrequently): the picture then lives
  // in normal memory. A picture left on the graphics chip would be copied back
  // on every frame it is drawn into a CPU-drawn frame — very slow on Windows.
  const filter = filterOf ? filterOf(bmp) : 'none';
  const cv = mkCanvas(bmp.width, bmp.height);
  const g = (cv as any).getContext('2d', { willReadFrequently: true }) as OffscreenCanvasRenderingContext2D;
  const baked = !!filter && filter !== 'none';
  if (baked) g.filter = filter;
  g.drawImage(bmp, 0, 0);
  if (tint && tint.preset !== 'none') { g.filter = 'none'; drawGradeTints(g, tint.preset, tint.intensity, bmp.width, bmp.height); }
  const out = 'transferToImageBitmap' in cv ? (cv as OffscreenCanvas).transferToImageBitmap() : await createImageBitmap(cv as HTMLCanvasElement);
  bmp.close();
  return { bmp: out, baked };
}

/**
 * Main-thread decoder shared by all render workers: each picture is decoded
 * and graded once; workers get copies. Keeps a small recently-used cache
 * because the workers render neighbouring frames.
 */
export class SharedDecoder {
  private cache = new Map<string, Promise<Decoded | null>>();
  private clipIds: Set<string>;
  private vids: Set<string>;
  private tintBake: ((id: string) => { preset: GradePresetId; intensity: number } | null) | null = null;
  constructor(project: Project, private blobs: Map<string, Blob>, private W: number, private H: number, private filterFor?: FilterFor, private keep = 10) {
    this.clipIds = new Set(project.clips.filter((c) => c.isImage).map((c) => c.media.id));
    this.vids = videoIds(project);
  }
  /** Bake the grade's colour layers into the pictures (CPU drawing) — or stop doing so. Clears the cache. */
  setTintBake(f: ((id: string) => { preset: GradePresetId; intensity: number } | null) | null) {
    this.tintBake = f;
    this.close();
  }
  get(id: string): Promise<Decoded | null> {
    const hit = this.cache.get(id);
    if (hit) { this.cache.delete(id); this.cache.set(id, hit); return hit; } // refresh LRU position
    const blob = this.blobs.get(id);
    const p = !blob || this.vids.has(id) ? Promise.resolve(null)
      : decodeImage(blob, this.W, this.H, this.filterFor && this.clipIds.has(id) ? (b) => this.filterFor!(id, b) : undefined, this.tintBake && this.clipIds.has(id) ? this.tintBake(id) : null).catch(() => null);
    this.cache.set(id, p);
    while (this.cache.size > this.keep) {
      const [old, op] = this.cache.entries().next().value as [string, Promise<Decoded | null>];
      this.cache.delete(old);
      op.then((d) => d?.bmp.close());
    }
    return p;
  }
  close() {
    this.cache.forEach((p) => p.then((d) => d?.bmp.close()));
    this.cache.clear();
  }
}

interface Span { a: number; b: number; ids: string[] }

export class SourceWindow {
  private bmps = new Map<string, ImageBitmap>();
  private pending = new Map<string, Promise<void>>();
  private baked = new Set<string>();
  private failed = new Set<string>();
  private spans: Span[] = [];
  private clipIds: Set<string>;
  private closed = false;

  /**
   * `remote`: get finished pictures from the main thread's SharedDecoder
   * (render workers) instead of decoding here.
   */
  constructor(project: Project, private blobs: Map<string, Blob>, private W: number, private H: number, private filterFor?: FilterFor, private remote?: RemoteFetch) {
    const vids = videoIds(project);
    // image clips: shown from start to end (+ a transition into the next one)
    for (const c of project.clips) if (c.isImage) this.spans.push({ a: c.start, b: c.start + c.duration, ids: [c.media.id] });
    // templates draw the clip under their start, the next clip and their photo slots
    for (const t of project.templateInstances || []) {
      const s = templateSources(project, t);
      const ids = [s.c0, s.c1, ...s.slots].filter((x): x is string => !!x && !vids.has(x) && (blobs.has(x) || !!remote));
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
    let d: Decoded | null;
    if (this.remote) d = await this.remote(id);
    else {
      const blob = this.blobs.get(id);
      d = blob ? await decodeImage(blob, this.W, this.H, this.filterFor && this.clipIds.has(id) ? (b) => this.filterFor!(id, b) : undefined) : null;
    }
    if (!d) { this.failed.add(id); return; }
    if (this.closed) { d.bmp.close(); return; }
    this.bmps.set(id, d.bmp);
    if (d.baked) this.baked.add(id);
  }

  /**
   * Make sure everything the frame at `t` draws is decoded; start decoding what
   * comes next; free what is behind. Returns undefined when nothing to wait for.
   */
  ensure(t: number): Promise<void> | undefined {
    const need = this.idsIn(t - 1.6, t + 0.05);
    const ahead = this.idsIn(t, t + AHEAD);
    const keep = this.idsIn(t - BACK, t + AHEAD);
    for (const [id, b] of this.bmps) if (!keep.has(id) && !need.has(id)) { b.close(); this.bmps.delete(id); this.baked.delete(id); }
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
