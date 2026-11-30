// ─────────────────────────────────────────────────────────────────
// Transition catalog. A transition plays at the START of a clip and blends it
// with the previous clip over `duration` seconds. Each transition is expressed
// as a set of draw "layers" (previous and/or incoming clip) with an alpha,
// translation and scale — composited by the renderer. Same engine drives the
// live preview and the MP4 export.
// ─────────────────────────────────────────────────────────────────

export interface TransitionDef {
  id: string;
  name: string;
  tags: string[];
  defaultDuration: number;
}

export interface TransLayer {
  which: 'prev' | 'curr';
  /** 0–1 */
  alpha: number;
  /** translation as a fraction of width/height */
  dx: number;
  dy: number;
  /** extra scale multiplier */
  scale: number;
  /** extra rotation in radians */
  rotate?: number;
  /** clip the layer to a growing shape (0 = hidden, 1 = full frame) */
  mask?: { shape: MaskShape; p: number };
}

export type MaskShape = 'circle' | 'wipe-left' | 'wipe-right' | 'wipe-up' | 'wipe-down' | 'diamond' | 'blinds' | 'split-v' | 'split-h' | 'clock' | 'heart' | 'diagonal' | 'bars-v' | 'star';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

type LayerFn = (p: number) => TransLayer[];

interface TransEntry extends TransitionDef {
  fn: LayerFn;
}

const T: TransEntry[] = [
  t('dissolve', 'Dissolve', ['Basic', 'Trending'], 0.5, (p) => [
    { which: 'prev', alpha: 1, dx: 0, dy: 0, scale: 1 },
    { which: 'curr', alpha: easeInOut(p), dx: 0, dy: 0, scale: 1 },
  ]),
  t('fade-black', 'Fade to Black', ['Basic'], 0.6, (p) =>
    p < 0.5
      ? [{ which: 'prev', alpha: 1 - p * 2, dx: 0, dy: 0, scale: 1 }]
      : [{ which: 'curr', alpha: (p - 0.5) * 2, dx: 0, dy: 0, scale: 1 }],
  ),
  t('fade-white', 'Fade to White', ['Basic'], 0.6, (p) =>
    // Approximated as a quick dissolve; the white flash is drawn by the renderer.
    p < 0.5
      ? [{ which: 'prev', alpha: 1 - p * 2, dx: 0, dy: 0, scale: 1 }]
      : [{ which: 'curr', alpha: (p - 0.5) * 2, dx: 0, dy: 0, scale: 1 }],
  ),
  t('slide-left', 'Slide Left', ['Basic', 'Camera'], 0.5, (p) => [
    { which: 'prev', alpha: 1, dx: -easeInOut(p), dy: 0, scale: 1 },
    { which: 'curr', alpha: 1, dx: 1 - easeInOut(p), dy: 0, scale: 1 },
  ]),
  t('slide-right', 'Slide Right', ['Basic', 'Camera'], 0.5, (p) => [
    { which: 'prev', alpha: 1, dx: easeInOut(p), dy: 0, scale: 1 },
    { which: 'curr', alpha: 1, dx: -(1 - easeInOut(p)), dy: 0, scale: 1 },
  ]),
  t('slide-up', 'Slide Up', ['Camera'], 0.5, (p) => [
    { which: 'prev', alpha: 1, dx: 0, dy: -easeInOut(p), scale: 1 },
    { which: 'curr', alpha: 1, dx: 0, dy: 1 - easeInOut(p), scale: 1 },
  ]),
  t('slide-down', 'Slide Down', ['Camera'], 0.5, (p) => [
    { which: 'prev', alpha: 1, dx: 0, dy: easeInOut(p), scale: 1 },
    { which: 'curr', alpha: 1, dx: 0, dy: -(1 - easeInOut(p)), scale: 1 },
  ]),
  t('zoom-in', 'Zoom In', ['Trending', 'Camera'], 0.5, (p) => [
    { which: 'prev', alpha: 1 - easeInOut(p), dx: 0, dy: 0, scale: 1 + 0.5 * p },
    { which: 'curr', alpha: easeInOut(p), dx: 0, dy: 0, scale: lerp(1.4, 1, p) },
  ]),
  t('zoom-out', 'Zoom Out', ['Trending', 'Camera'], 0.5, (p) => [
    { which: 'prev', alpha: 1 - easeInOut(p), dx: 0, dy: 0, scale: lerp(1, 0.6, p) },
    { which: 'curr', alpha: easeInOut(p), dx: 0, dy: 0, scale: lerp(0.7, 1, p) },
  ]),
  t('whip-left', 'Whip Left', ['Trending'], 0.35, (p) => [
    { which: 'prev', alpha: 1 - p, dx: -0.4 * p, dy: 0, scale: 1 },
    { which: 'curr', alpha: p, dx: 0.4 * (1 - p), dy: 0, scale: 1 },
  ]),
  // ── New batch ──
  t('spin', 'Spin', ['Trending'], 0.5, (p) => [
    { which: 'prev', alpha: 1 - easeInOut(p), dx: 0, dy: 0, scale: 1 + 0.3 * p, rotate: 0.6 * p },
    { which: 'curr', alpha: easeInOut(p), dx: 0, dy: 0, scale: lerp(1.3, 1, p), rotate: lerp(-0.6, 0, p) },
  ]),
  t('zoom-blur', 'Zoom Blur', ['Trending', 'Camera'], 0.4, (p) => [
    { which: 'prev', alpha: 1 - easeInOut(p), dx: 0, dy: 0, scale: lerp(1, 1.6, p) },
    { which: 'curr', alpha: easeInOut(p), dx: 0, dy: 0, scale: lerp(1.6, 1, p) },
  ]),
  t('slide-diag', 'Diagonal Slide', ['Camera'], 0.5, (p) => [
    { which: 'prev', alpha: 1, dx: -easeInOut(p), dy: -easeInOut(p), scale: 1 },
    { which: 'curr', alpha: 1, dx: 1 - easeInOut(p), dy: 1 - easeInOut(p), scale: 1 },
  ]),
  t('glitch', 'Glitch', ['Glitch'], 0.35, (p) => [
    { which: 'prev', alpha: 1 - p, dx: 0.02 * Math.sin(p * 60), dy: 0.01 * Math.cos(p * 50), scale: 1 },
    { which: 'curr', alpha: p, dx: 0.02 * Math.cos(p * 55), dy: 0, scale: 1 },
  ]),
  t('push-up', 'Push Up', ['Camera'], 0.5, (p) => [
    { which: 'prev', alpha: 1, dx: 0, dy: -easeInOut(p), scale: 1 },
    { which: 'curr', alpha: 1, dx: 0, dy: 1 - easeInOut(p), scale: 1 },
  ]),
  t('film-burn', 'Film Burn', ['Trending', 'Light'], 0.6, (p) => [
    { which: 'prev', alpha: 1 - easeInOut(p), dx: 0, dy: 0, scale: 1 + 0.04 * p },
    { which: 'curr', alpha: easeInOut(p), dx: 0, dy: 0, scale: lerp(1.04, 1, p) },
  ]),
  t('zoom-cut', 'Zoom Cut', ['Trending', 'Camera'], 0.3, (p) =>
    p < 0.5
      ? [{ which: 'prev', alpha: 1, dx: 0, dy: 0, scale: 1 + 0.35 * easeInOut(p * 2) }]
      : [{ which: 'curr', alpha: 1, dx: 0, dy: 0, scale: lerp(1.25, 1, easeInOut((p - 0.5) * 2)) }],
  ),
  // ── v2.4: 20 more ──
  t('flash-white', 'Flash Cut (white)', ['Trending', 'Light'], 0.3, (p) => [{ which: p < 0.5 ? 'prev' : 'curr', alpha: 1, dx: 0, dy: 0, scale: p < 0.5 ? 1 + 0.06 * p : lerp(1.05, 1, (p - 0.5) * 2) }]),
  t('flash-black', 'Dip Cut (black)', ['Basic'], 0.3, (p) => [{ which: p < 0.5 ? 'prev' : 'curr', alpha: 1, dx: 0, dy: 0, scale: 1 }]),
  t('light-leak', 'Light Leak', ['Trending', 'Light'], 0.8, (p) => [
    { which: 'prev', alpha: 1, dx: 0, dy: 0, scale: 1 + 0.03 * p },
    { which: 'curr', alpha: easeInOut(clamp01((p - 0.25) / 0.6)), dx: 0, dy: 0, scale: lerp(1.03, 1, p) },
  ]),
  t('rgb-split', 'RGB Split Glitch', ['Glitch', 'Trending'], 0.35, (p) => [
    { which: 'prev', alpha: 1 - p, dx: 0.03 * Math.sin(p * 80), dy: 0, scale: 1 + 0.04 * p },
    { which: 'curr', alpha: p, dx: -0.03 * Math.sin(p * 70), dy: 0.01 * Math.cos(p * 60), scale: lerp(1.04, 1, p) },
  ]),
  t('zoom-through', 'Zoom Through', ['Trending', 'Camera'], 0.45, (p) => [
    { which: 'prev', alpha: 1 - clamp01((p - 0.35) / 0.3), dx: 0, dy: 0, scale: 1 + 2.2 * Math.pow(p, 2) },
    { which: 'curr', alpha: clamp01((p - 0.35) / 0.3), dx: 0, dy: 0, scale: lerp(0.6, 1, easeInOut(p)) },
  ]),
  t('spin-zoom', 'Spin Zoom', ['Trending'], 0.45, (p) => [
    { which: 'prev', alpha: 1 - easeInOut(p), dx: 0, dy: 0, scale: 1 + 0.8 * p, rotate: 1.2 * p * p },
    { which: 'curr', alpha: easeInOut(p), dx: 0, dy: 0, scale: lerp(1.6, 1, easeInOut(p)), rotate: lerp(-1.2, 0, easeInOut(p)) },
  ]),
  t('whip-right', 'Whip Right', ['Trending'], 0.35, (p) => [
    { which: 'prev', alpha: 1 - p, dx: 0.4 * p, dy: 0, scale: 1 },
    { which: 'curr', alpha: p, dx: -0.4 * (1 - p), dy: 0, scale: 1 },
  ]),
  t('whip-up', 'Whip Up', ['Trending'], 0.35, (p) => [
    { which: 'prev', alpha: 1 - p, dx: 0, dy: -0.4 * p, scale: 1 },
    { which: 'curr', alpha: p, dx: 0, dy: 0.4 * (1 - p), scale: 1 },
  ]),
  t('shake-cut', 'Shake Cut', ['Trending', 'Camera'], 0.3, (p) => [
    { which: p < 0.5 ? 'prev' : 'curr', alpha: 1, dx: 0.025 * Math.sin(p * 90) * (1 - Math.abs(p - 0.5) * 2), dy: 0.02 * Math.cos(p * 75) * (1 - Math.abs(p - 0.5) * 2), scale: 1.06 },
  ]),
  t('drop-in', 'Drop In (bounce)', ['Camera'], 0.5, (p) => {
    const k = clamp01(p), b = k < 0.7 ? Math.pow(k / 0.7, 2) : 1 - Math.sin((k - 0.7) / 0.3 * Math.PI) * 0.06;
    return [{ which: 'prev', alpha: 1, dx: 0, dy: 0, scale: 1 }, { which: 'curr', alpha: 1, dx: 0, dy: -(1 - b), scale: 1 }];
  }),
  t('circle-reveal', 'Circle Reveal', ['Shape', 'Trending'], 0.6, (p) => [
    { which: 'prev', alpha: 1, dx: 0, dy: 0, scale: 1 },
    { which: 'curr', alpha: 1, dx: 0, dy: 0, scale: lerp(1.08, 1, p), mask: { shape: 'circle', p: easeInOut(p) } },
  ]),
  t('wipe-left', 'Wipe Left', ['Shape', 'Basic'], 0.5, (p) => [
    { which: 'prev', alpha: 1, dx: 0, dy: 0, scale: 1 },
    { which: 'curr', alpha: 1, dx: 0, dy: 0, scale: 1, mask: { shape: 'wipe-left', p: easeInOut(p) } },
  ]),
  t('wipe-down', 'Wipe Down', ['Shape'], 0.5, (p) => [
    { which: 'prev', alpha: 1, dx: 0, dy: 0, scale: 1 },
    { which: 'curr', alpha: 1, dx: 0, dy: 0, scale: 1, mask: { shape: 'wipe-down', p: easeInOut(p) } },
  ]),
  t('diamond', 'Diamond Reveal', ['Shape'], 0.6, (p) => [
    { which: 'prev', alpha: 1, dx: 0, dy: 0, scale: 1 },
    { which: 'curr', alpha: 1, dx: 0, dy: 0, scale: 1, mask: { shape: 'diamond', p: easeInOut(p) } },
  ]),
  t('blinds', 'Blinds', ['Shape'], 0.6, (p) => [
    { which: 'prev', alpha: 1, dx: 0, dy: 0, scale: 1 },
    { which: 'curr', alpha: 1, dx: 0, dy: 0, scale: 1, mask: { shape: 'blinds', p: easeInOut(p) } },
  ]),
  t('split-open', 'Split Open', ['Shape', 'Trending'], 0.55, (p) => [
    { which: 'prev', alpha: 1, dx: 0, dy: 0, scale: 1 },
    { which: 'curr', alpha: 1, dx: 0, dy: 0, scale: lerp(1.1, 1, p), mask: { shape: 'split-v', p: easeInOut(p) } },
  ]),
  t('clock-wipe', 'Clock Wipe', ['Shape'], 0.7, (p) => [
    { which: 'prev', alpha: 1, dx: 0, dy: 0, scale: 1 },
    { which: 'curr', alpha: 1, dx: 0, dy: 0, scale: 1, mask: { shape: 'clock', p: easeInOut(p) } },
  ]),
  t('heart-reveal', 'Heart Reveal', ['Shape'], 0.7, (p) => [
    { which: 'prev', alpha: 1, dx: 0, dy: 0, scale: 1 },
    { which: 'curr', alpha: 1, dx: 0, dy: 0, scale: 1, mask: { shape: 'heart', p: easeInOut(p) } },
  ]),
  t('diagonal-wipe', 'Diagonal Wipe', ['Shape', 'Trending'], 0.5, (p) => [
    { which: 'prev', alpha: 1, dx: 0, dy: 0, scale: 1 },
    { which: 'curr', alpha: 1, dx: 0, dy: 0, scale: 1, mask: { shape: 'diagonal', p: easeInOut(p) } },
  ]),
  t('bars-reveal', 'Bars Reveal', ['Shape'], 0.6, (p) => [
    { which: 'prev', alpha: 1, dx: 0, dy: 0, scale: 1 },
    { which: 'curr', alpha: 1, dx: 0, dy: 0, scale: 1, mask: { shape: 'bars-v', p: easeInOut(p) } },
  ]),
];

/** Path for a transition mask (0 = nothing, 1 = full frame). */
export function maskPath(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, shape: MaskShape, p: number, W: number, H: number): void {
  const k = clamp01(p);
  ctx.beginPath();
  switch (shape) {
    case 'circle': ctx.arc(W / 2, H / 2, Math.max(0.5, Math.hypot(W, H) * 0.5 * k), 0, Math.PI * 2); break;
    case 'wipe-left': ctx.rect(W * (1 - k), 0, W * k, H); break;
    case 'wipe-right': ctx.rect(0, 0, W * k, H); break;
    case 'wipe-up': ctx.rect(0, H * (1 - k), W, H * k); break;
    case 'wipe-down': ctx.rect(0, 0, W, H * k); break;
    case 'diamond': { const r = (W + H) * 0.5 * k; ctx.moveTo(W / 2, H / 2 - r); ctx.lineTo(W / 2 + r, H / 2); ctx.lineTo(W / 2, H / 2 + r); ctx.lineTo(W / 2 - r, H / 2); ctx.closePath(); break; }
    case 'blinds': { const n = 8, bh = H / n; for (let i = 0; i < n; i++) ctx.rect(0, i * bh, W, bh * k); break; }
    case 'bars-v': { const n = 10, bw = W / n; for (let i = 0; i < n; i++) { const d = clamp01(k * 1.6 - (i / n) * 0.6); ctx.rect(i * bw, 0, bw, H * d); } break; }
    case 'split-v': ctx.rect(W / 2 - (W / 2) * k, 0, W * k, H); break;
    case 'split-h': ctx.rect(0, H / 2 - (H / 2) * k, W, H * k); break;
    case 'clock': { const r = Math.hypot(W, H); ctx.moveTo(W / 2, H / 2); ctx.arc(W / 2, H / 2, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); ctx.closePath(); break; }
    case 'diagonal': { const d = (W + H) * k; ctx.moveTo(0, 0); ctx.lineTo(Math.min(d, W), 0); if (d > W) ctx.lineTo(W, Math.min(H, d - W)); ctx.lineTo(Math.max(0, d - H), Math.min(H, d)); if (d < H) ctx.lineTo(0, d); else ctx.lineTo(0, H); ctx.closePath(); break; }
    case 'heart': case 'star': {
      const sc = Math.hypot(W, H) * 0.75 * k, cx = W / 2, cy = H / 2;
      if (shape === 'heart') {
        ctx.moveTo(cx, cy + sc * 0.35);
        ctx.bezierCurveTo(cx - sc * 0.9, cy - sc * 0.25, cx - sc * 0.35, cy - sc * 0.85, cx, cy - sc * 0.3);
        ctx.bezierCurveTo(cx + sc * 0.35, cy - sc * 0.85, cx + sc * 0.9, cy - sc * 0.25, cx, cy + sc * 0.35);
      } else {
        for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? sc * 0.4 : sc; ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
      }
      ctx.closePath(); break;
    }
  }
}

function t(id: string, name: string, tags: string[], defaultDuration: number, fn: LayerFn): TransEntry {
  return { id, name, tags, defaultDuration, fn };
}

const BY_ID = new Map<string, TransEntry>(T.map((e) => [e.id, e]));

export const TRANS_NONE_ID = 'none';

export function transitionCatalog(): TransitionDef[] {
  return T.map(({ fn, ...def }) => def);
}

export function transitionTags(): string[] {
  const set = new Set<string>();
  for (const e of T) e.tags.forEach((x) => set.add(x));
  return ['All', ...Array.from(set)];
}

export function transitionName(id: string | undefined): string {
  if (!id || id === TRANS_NONE_ID) return 'None';
  return BY_ID.get(id)?.name || 'None';
}

export function transitionDefaultDuration(id: string): number {
  return BY_ID.get(id)?.defaultDuration ?? 0.5;
}

/** The layers to composite for a transition at progress p ∈ [0,1]. */
export function transitionLayers(id: string, p: number): TransLayer[] {
  const e = BY_ID.get(id);
  if (!e) return [{ which: 'curr', alpha: 1, dx: 0, dy: 0, scale: 1 }];
  return e.fn(clamp01(p));
}

/** Some transitions flash a solid colour mid-way (e.g. fade to white). */
export function transitionFlash(id: string, p: number): { color: string; alpha: number; blend?: GlobalCompositeOperation } | null {
  if (id === 'film-burn') {
    const a = Math.pow(1 - Math.abs(p - 0.5) * 2, 1.5) * 0.85;
    return { color: '#ff8a2a', alpha: a };
  }
  if (id === 'fade-white') {
    const a = 1 - Math.abs(p - 0.5) * 2; // peaks at p=0.5
    return { color: '#ffffff', alpha: a };
  }
  if (id === 'flash-white') return { color: '#ffffff', alpha: Math.pow(1 - Math.abs(p - 0.5) * 2, 2) };
  if (id === 'flash-black') return { color: '#000000', alpha: Math.pow(1 - Math.abs(p - 0.5) * 2, 1.5) };
  if (id === 'light-leak') return { color: '#ffb45a', alpha: Math.pow(1 - Math.abs(p - 0.45) * 2, 1.4) * 0.75, blend: 'screen' };
  if (id === 'rgb-split') return { color: p * 7 % 2 < 1 ? '#ff2bd6' : '#2bd9ff', alpha: 0.22 * (1 - Math.abs(p - 0.5) * 2), blend: 'screen' };
  if (id === 'zoom-through' || id === 'spin-zoom') return { color: '#ffffff', alpha: 0.35 * Math.pow(1 - Math.abs(p - 0.5) * 2, 3), blend: 'screen' };
  return null;
}
