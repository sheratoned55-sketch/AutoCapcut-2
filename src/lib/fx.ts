// Colour grading, film grain, vignette, auto Ken Burns and keyword punch-ins.
// Everything here is a pure function of (time, clip) so the live preview and
// the MP4 export produce identical frames.
import { GradePresetId, GradeSettings, AutoAnimationSettings, MotionStyleId } from '../types';
import { FrameTransform, IDENTITY } from './animations';
import { rng } from './text';

type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface GradeDef {
  id: GradePresetId;
  name: string;
  /** css filter applied while drawing the image */
  filter: (k: number) => string;
  /** colour washes composited on top */
  tints: { color: string; op: GlobalCompositeOperation; alpha: number }[];
  /** swatch for the UI */
  swatch: string;
}

const f = (k: number, parts: Record<string, number>) =>
  Object.entries(parts)
    .map(([name, v]) => {
      const neutral = name === 'sepia' || name === 'grayscale' || name === 'hue-rotate' ? 0 : 1;
      const val = neutral + (v - neutral) * k;
      return name === 'hue-rotate' ? `${name}(${val}deg)` : `${name}(${val.toFixed(3)})`;
    })
    .join(' ');

export const GRADES: GradeDef[] = [
  { id: 'none', name: 'None', filter: () => 'none', tints: [], swatch: '#3a3d45' },
  {
    id: 'teal-orange', name: 'Teal & Orange', swatch: '#2a8a8f',
    filter: (k) => f(k, { contrast: 1.12, saturate: 1.18 }),
    tints: [{ color: '#0f6f7c', op: 'soft-light', alpha: 0.35 }, { color: '#ff8a3d', op: 'soft-light', alpha: 0.18 }],
  },
  {
    // modern YouTube documentary: deep teal shadows, amber highlights, crushed blacks, a little less colour
    id: 'explorer', name: 'Explorer Doc (teal / amber)', swatch: '#1f5f6b',
    filter: (k) => f(k, { contrast: 1.2, saturate: 0.92, brightness: 0.97 }),
    tints: [{ color: '#0b4a57', op: 'soft-light', alpha: 0.4 }, { color: '#ff9a3d', op: 'soft-light', alpha: 0.16 }],
  },
  {
    id: 'vintage-film', name: 'Vintage Film', swatch: '#b08a5a',
    filter: (k) => f(k, { sepia: 0.35, contrast: 0.92, saturate: 0.8, brightness: 1.03 }),
    tints: [{ color: '#f3d9a4', op: 'multiply', alpha: 0.18 }, { color: '#2b1d10', op: 'lighten', alpha: 0.12 }],
  },
  {
    id: 'dark-moody', name: 'Dark Moody', swatch: '#283040',
    filter: (k) => f(k, { brightness: 0.82, contrast: 1.18, saturate: 0.72 }),
    tints: [{ color: '#1c2a44', op: 'soft-light', alpha: 0.45 }],
  },
  {
    id: 'golden-hour', name: 'Golden Hour', swatch: '#d99a3c',
    filter: (k) => f(k, { brightness: 1.05, saturate: 1.15, contrast: 1.04 }),
    tints: [{ color: '#ffb347', op: 'soft-light', alpha: 0.35 }],
  },
  {
    id: 'bw-archive', name: 'B&W Archive', swatch: '#8c8c8c',
    filter: (k) => f(k, { grayscale: 1, contrast: 1.25, brightness: 0.95 }),
    tints: [],
  },
  {
    id: 'sepia-1900', name: '1900s Sepia', swatch: '#8a6a43',
    filter: (k) => f(k, { grayscale: 1, sepia: 0.75, contrast: 1.1, brightness: 0.95 }),
    tints: [{ color: '#e8cfa0', op: 'multiply', alpha: 0.2 }],
  },
  {
    id: 'cold-archive', name: 'Cold Archive', swatch: '#5d7486',
    filter: (k) => f(k, { saturate: 0.45, contrast: 1.12, brightness: 0.96 }),
    tints: [{ color: '#4f6f8f', op: 'soft-light', alpha: 0.4 }],
  },
  {
    id: 'faded-70s', name: 'Faded 70s', swatch: '#c5946a',
    filter: (k) => f(k, { contrast: 0.85, saturate: 0.9, brightness: 1.06, sepia: 0.15 }),
    tints: [{ color: '#ffd1a1', op: 'soft-light', alpha: 0.3 }, { color: '#26304a', op: 'lighten', alpha: 0.15 }],
  },
];

const GRADE_BY_ID = new Map(GRADES.map((g) => [g.id, g]));
export const gradeDef = (id: GradePresetId | undefined) => GRADE_BY_ID.get(id || 'none') || GRADES[0];

export const DEFAULT_GRADE: GradeSettings = {
  preset: 'none', adaptive: true, grain: false, grainStrength: 0.35, vignette: false, vignetteStrength: 0.45, intensity: 1,
};

export const DEFAULT_AUTO_ANIM: AutoAnimationSettings = {
  enabled: false, kenBurns: true, kenBurnsAmount: 0.1, punchIn: true, transition: 'auto', transitionDuration: 0.5, style: 'documentary',
};

// ─── Brightness-adaptive exposure ─────────────────────────────────

const lumCache = new WeakMap<object, number>();
let probe: OffscreenCanvas | HTMLCanvasElement | null = null;

/** Mean luminance (0–1) of a drawable, measured once at 24×24 and cached. */
export function meanLuminance(src: CanvasImageSource): number {
  const key = src as unknown as object;
  const hit = lumCache.get(key);
  if (hit !== undefined) return hit;
  if (typeof HTMLVideoElement !== 'undefined' && src instanceof HTMLVideoElement) return 0.45; // don't cache moving frames
  try {
    if (!probe) probe = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(24, 24) : Object.assign(document.createElement('canvas'), { width: 24, height: 24 });
    const c = (probe as any).getContext('2d', { willReadFrequently: true }) as Ctx2D;
    c.clearRect(0, 0, 24, 24);
    c.drawImage(src, 0, 0, 24, 24);
    const d = c.getImageData(0, 0, 24, 24).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    const lum = sum / (d.length / 4) / 255;
    lumCache.set(key, lum);
    return lum;
  } catch {
    return 0.45;
  }
}

/** Full css filter string for drawing a clip with the given grade. */
export function gradeFilter(g: GradeSettings, preset: GradePresetId, lum: number | null): string {
  const def = gradeDef(preset);
  const parts: string[] = [];
  const base = def.filter(g.intensity ?? 1);
  if (base !== 'none') parts.push(base);
  if (g.adaptive && lum !== null) {
    // gently pull very dark / very bright images toward a mid exposure
    const b = Math.max(0.85, Math.min(1.22, 1 + (0.45 - lum) * 0.7));
    if (Math.abs(b - 1) > 0.01) parts.push(`brightness(${b.toFixed(3)})`);
  }
  return parts.length ? parts.join(' ') : 'none';
}

export function drawGradeTints(ctx: Ctx2D, preset: GradePresetId, intensity: number, W: number, H: number): void {
  const def = gradeDef(preset);
  if (!def.tints.length) return;
  ctx.save();
  for (const t of def.tints) {
    ctx.globalCompositeOperation = t.op;
    ctx.globalAlpha = t.alpha * intensity;
    ctx.fillStyle = t.color;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}

// ─── Grain & vignette ────────────────────────────────────────────

const GRAIN_TILES: (OffscreenCanvas | HTMLCanvasElement)[] = [];
function grainTile(i: number) {
  if (GRAIN_TILES.length === 0) {
    for (let n = 0; n < 4; n++) {
      const S = 160;
      const c: any = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(S, S) : Object.assign(document.createElement('canvas'), { width: S, height: S });
      const g = c.getContext('2d') as Ctx2D;
      const img = g.createImageData(S, S);
      const r = rng(1234 + n * 77);
      // Signed grain: white specks lighten, black specks darken, drawn with a
      // plain (fast) blend. Matches the old 'overlay' look in the mid-tones —
      // lighter in shadows/highlights — at a third of the cost per frame.
      for (let p = 0; p < img.data.length; p += 4) {
        const d = r() - 0.5;
        img.data[p] = img.data[p + 1] = img.data[p + 2] = d > 0 ? 255 : 0;
        img.data[p + 3] = Math.min(255, Math.round(Math.abs(d) * 2 * 255));
      }
      g.putImageData(img, 0, 0);
      GRAIN_TILES.push(c);
    }
  }
  return GRAIN_TILES[i % GRAIN_TILES.length];
}

/** Film grain: a signed noise tile, varied per frame (deterministic). */
export function drawGrain(ctx: Ctx2D, time: number, strength: number, W: number, H: number): void {
  const frame = Math.floor(time * 24);
  const tile = grainTile(frame);
  const r = rng(frame * 31 + 7);
  const ox = Math.floor(r() * 160), oy = Math.floor(r() * 160);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, strength)) * 0.32;
  ctx.imageSmoothingEnabled = false; // crisp grain, and much cheaper to scale
  const scale = Math.max(1, Math.round(Math.min(W, H) / 540));
  for (let y = -oy; y < H; y += 160 * scale) {
    for (let x = -ox; x < W; x += 160 * scale) ctx.drawImage(tile as any, x, y, 160 * scale, 160 * scale);
  }
  ctx.restore();
}

// The vignette is rendered once per frame size and then just blitted (a
// radial gradient fill every frame costs ~5 ms at 1080p on the CPU).
const vigCache = new Map<string, OffscreenCanvas | HTMLCanvasElement>();
export function drawVignette(ctx: Ctx2D, strength: number, W: number, H: number): void {
  const key = `${W}x${H}`;
  let v = vigCache.get(key);
  if (!v) {
    v = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W, H) : Object.assign(document.createElement('canvas'), { width: W, height: H });
    const c = (v as any).getContext('2d') as Ctx2D;
    const g = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.hypot(W, H) / 2);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,1)');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    if (vigCache.size > 6) vigCache.clear();
    vigCache.set(key, v);
  }
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, strength)) * 0.85;
  ctx.drawImage(v as CanvasImageSource, 0, 0);
  ctx.restore();
}

// ─── Auto Ken Burns ──────────────────────────────────────────────

export const KB_MOVES = ['zoom-in', 'zoom-out', 'pan-left', 'pan-right', 'pan-up', 'zoom-in-right'] as const;

/** One move per clip index, never the same move twice in a row. */
export function kenBurnsPlan(count: number, seed = 7): number[] {
  const out: number[] = [];
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    let m = Math.floor(r() * KB_MOVES.length);
    if (i > 0 && m === out[i - 1]) m = (m + 1 + Math.floor(r() * (KB_MOVES.length - 1))) % KB_MOVES.length;
    out.push(m);
  }
  return out;
}

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

export function kenBurnsTransform(move: number, localT: number, dur: number, amount: number): FrameTransform {
  const p = easeInOut(Math.max(0, Math.min(1, dur > 0 ? localT / dur : 0)));
  const a = amount;
  const base = 1 + a; // stay zoomed enough that pans never show edges
  switch (KB_MOVES[move % KB_MOVES.length]) {
    case 'zoom-in': return { ...IDENTITY, scale: 1 + a * p };
    case 'zoom-out': return { ...IDENTITY, scale: 1 + a * (1 - p) };
    case 'pan-left': return { ...IDENTITY, scale: base, translateX: (a / 2) * (1 - 2 * p) * 0.9 };
    case 'pan-right': return { ...IDENTITY, scale: base, translateX: -(a / 2) * (1 - 2 * p) * 0.9 };
    case 'pan-up': return { ...IDENTITY, scale: base, translateY: (a / 2) * (1 - 2 * p) * 0.9 };
    default: return { ...IDENTITY, scale: 1 + a * p, translateX: -(a / 3) * p };
  }
}

/** Keyword punch-in: quick 6% push that settles over ~0.6s. */
export function punchScale(time: number, punchTimes: number[]): number {
  // binary search last punch <= time
  let lo = 0, hi = punchTimes.length - 1, idx = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (punchTimes[mid] <= time) { idx = mid; lo = mid + 1; } else hi = mid - 1;
  }
  if (idx < 0) return 1;
  const dt = time - punchTimes[idx];
  if (dt > 0.7) return 1;
  if (dt < 0.12) return 1 + 0.06 * (dt / 0.12);
  return 1 + 0.06 * (1 - easeInOut((dt - 0.12) / 0.58));
}

// ─── Motion engines (video template styles) ─────────────────────

export const MOTION_STYLES: { id: MotionStyleId; name: string; desc: string }[] = [
  { id: 'documentary', name: 'Documentary', desc: 'Alternating Ken Burns zooms & pans' },
  { id: 'storytelling', name: 'Storytelling', desc: 'Soft reveal, slow push & gentle drift' },
  { id: 'cinematic', name: 'Cinematic', desc: 'Slow push-in with a subtle camera roll' },
  { id: 'viral', name: 'Shorts / Viral', desc: 'Punchy zoom-pop on every cut, fast zoom' },
  { id: 'handheld', name: 'Handheld', desc: 'Organic camera sway, like it was filmed' },
  { id: 'slideshow', name: 'Slideshow', desc: 'Smooth side-to-side pans only' },
  { id: 'news', name: 'News Report', desc: 'Quick slide-in, then steady' },
  { id: 'dreamy', name: 'Dreamy', desc: 'Floating, breathing motion' },
  { id: 'trailer', name: 'Trailer', desc: 'Aggressive push-ins that build tension' },
  { id: 'explainer', name: 'Explainer', desc: 'Bouncy pop-in, then hold' },
  // ── v2.4: 16 more camera moves ──
  { id: 'velocity', name: 'Velocity / Speed Ramp', desc: 'Fast zoom in, slow middle, fast out — the trending velocity edit' },
  { id: 'beat-pulse', name: 'Beat Pulse', desc: 'Zoom pulse every half second, like cutting to the beat' },
  { id: 'parallax', name: '2.5D Parallax', desc: 'Push-in with a counter pan — fake depth' },
  { id: 'orbit', name: 'Orbit', desc: 'Slow arc around the subject with a gentle roll' },
  { id: 'tilt-up', name: 'Tilt Up', desc: 'Camera tilts up the image (great for tall photos)' },
  { id: 'tilt-down', name: 'Tilt Down', desc: 'Camera tilts down the image' },
  { id: 'snap-zoom', name: 'Snap Zoom', desc: 'Holds, then snaps in twice — dramatic emphasis' },
  { id: 'diagonal-drift', name: 'Diagonal Drift', desc: 'Corner-to-corner glide' },
  { id: 'vertigo', name: 'Vertigo', desc: 'Dolly-zoom feel: push in while the frame breathes' },
  { id: 'elastic', name: 'Elastic Pop', desc: 'Springy overshoot in, then slow push' },
  { id: 'impact-shake', name: 'Impact Shake', desc: 'Hard shake on the cut, then steady push' },
  { id: 'slow-reveal', name: 'Slow Reveal (zoom out)', desc: 'Starts close and slowly pulls back' },
  { id: 'spiral', name: 'Spiral In', desc: 'Rotating push-in' },
  { id: 'push-pull', name: 'Push & Pull', desc: 'Zooms in then eases back out' },
  { id: 'float-up', name: 'Float Up', desc: 'Weightless upward drift' },
  { id: 'whip-settle', name: 'Whip & Settle', desc: 'Arrives with a fast sideways whip, then settles' },
];

const easeOutBack = (t: number) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

/** Camera motion for clip `idx` at `localT` seconds into a clip of `dur` seconds. */
export function motionTransform(style: MotionStyleId, move: number, idx: number, localT: number, dur: number, amount: number): FrameTransform {
  const a = amount;
  const p = Math.max(0, Math.min(1, dur > 0 ? localT / dur : 0));
  const e = easeInOut(p);
  const dir = idx % 2 === 0 ? 1 : -1;
  switch (style) {
    case 'storytelling': {
      const reveal = localT < 0.8 ? 0.06 * (1 - easeOut(localT / 0.8)) : 0; // soft settle from slightly zoomed
      return { ...IDENTITY, scale: 1.03 + a * 0.7 * e + reveal, translateX: dir * a * 0.18 * Math.sin(p * Math.PI * 0.9), translateY: -a * 0.08 * e };
    }
    case 'cinematic':
      return { ...IDENTITY, scale: 1.02 + a * 0.9 * e, rotate: dir * 0.012 * a * 5 * (e - 0.5), translateY: a * 0.06 * (0.5 - e) };
    case 'viral': {
      const pop = localT < 0.28 ? 0.22 * (1 - easeOut(localT / 0.28)) : 0;
      const shake = localT < 0.3 ? Math.sin(localT * 90) * 0.004 * (1 - localT / 0.3) : 0;
      return { ...IDENTITY, scale: 1 + pop + a * 1.4 * p, translateX: shake, translateY: shake * 0.6 };
    }
    case 'handheld': {
      const t = localT + idx * 3.1;
      return { ...IDENTITY, scale: 1.06 + a * 0.2 * e,
        translateX: a * 0.08 * (Math.sin(t * 1.3) * 0.6 + Math.sin(t * 2.9) * 0.3 + Math.sin(t * 6.1) * 0.1),
        translateY: a * 0.06 * (Math.cos(t * 1.1) * 0.6 + Math.sin(t * 3.7) * 0.3),
        rotate: a * 0.03 * Math.sin(t * 0.9) };
    }
    case 'slideshow':
      return { ...IDENTITY, scale: 1 + a, translateX: dir * (a / 2) * (1 - 2 * e) * 0.9 };
    case 'news': {
      const s = localT < 0.35 ? 1 - easeOut(localT / 0.35) : 0;
      return { ...IDENTITY, scale: 1.02 + a * 0.3 * e, translateX: dir * 0.3 * s };
    }
    case 'dreamy': {
      const t = localT + idx * 2.3;
      return { ...IDENTITY, scale: 1.06 + 0.025 * Math.sin(t * 0.8) + a * 0.3 * e,
        translateX: a * 0.12 * Math.sin(t * 0.45), translateY: a * 0.08 * Math.cos(t * 0.37), rotate: 0.006 * Math.sin(t * 0.5) };
    }
    case 'trailer':
      return { ...IDENTITY, scale: 1 + a * 2.2 * Math.pow(p, 0.7), translateY: -a * 0.05 * p };
    case 'explainer': {
      const s = localT < 0.4 ? 0.85 + 0.15 * easeOutBack(localT / 0.4) : 1;
      return { ...IDENTITY, scale: s * (1 + a * 0.25 * e) };
    }
    case 'velocity': {
      // speed ramp: fast → slow → fast (cubic in the middle)
      const v = p < 0.18 ? easeOut(p / 0.18) * 0.45 : p > 0.82 ? 0.55 + 0.45 * Math.pow((p - 0.82) / 0.18, 2) : 0.45 + 0.1 * ((p - 0.18) / 0.64);
      return { ...IDENTITY, scale: 1 + a * 2.4 * v, translateX: dir * a * 0.05 * v };
    }
    case 'beat-pulse': {
      const ph2 = (localT % 0.5) / 0.5;
      const pulse = Math.exp(-ph2 * 7) * 0.035;
      return { ...IDENTITY, scale: 1.04 + a * 0.6 * e + pulse };
    }
    case 'parallax':
      return { ...IDENTITY, scale: 1.08 + a * 1.1 * e, translateX: dir * a * 0.35 * (e - 0.5), translateY: -a * 0.12 * (e - 0.5) };
    case 'orbit': {
      const ang = (p - 0.5) * Math.PI * 0.5 * dir;
      return { ...IDENTITY, scale: 1.12 + a * 0.4 * e, translateX: Math.sin(ang) * a * 0.35, translateY: (1 - Math.cos(ang)) * a * 0.2, rotate: ang * 0.04 };
    }
    case 'tilt-up':
      return { ...IDENTITY, scale: 1.12 + a * 0.4, translateY: (a * 0.6 + 0.04) * (e - 0.5) };
    case 'tilt-down':
      return { ...IDENTITY, scale: 1.12 + a * 0.4, translateY: -(a * 0.6 + 0.04) * (e - 0.5) };
    case 'snap-zoom': {
      const st = (x: number, at: number) => (x < at ? 0 : easeOut(Math.min(1, (x - at) / 0.08)));
      return { ...IDENTITY, scale: 1.02 + a * 0.2 * p + 0.09 * st(localT, dur * 0.3) + 0.09 * st(localT, dur * 0.62) };
    }
    case 'diagonal-drift':
      return { ...IDENTITY, scale: 1.1 + a * 0.5, translateX: dir * a * 0.45 * (0.5 - e), translateY: a * 0.3 * (0.5 - e) };
    case 'vertigo': {
      const br = Math.sin(p * Math.PI) * 0.04;
      return { ...IDENTITY, scale: 1.02 + a * 1.6 * e - br, translateY: -a * 0.04 * e };
    }
    case 'elastic': {
      const k = Math.min(1, localT / 0.6);
      const el = k >= 1 ? 1 : 1 - Math.pow(2, -10 * k) * Math.cos(k * 10 * 2.2);
      return { ...IDENTITY, scale: (0.8 + 0.2 * el) * (1 + a * 0.4 * e) + 0.02 };
    }
    case 'impact-shake': {
      const sh = localT < 0.45 ? (1 - localT / 0.45) : 0;
      return { ...IDENTITY, scale: 1.06 + a * 0.6 * e + sh * 0.04, translateX: Math.sin(localT * 95) * 0.012 * sh, translateY: Math.cos(localT * 83) * 0.01 * sh, rotate: Math.sin(localT * 70) * 0.01 * sh };
    }
    case 'slow-reveal':
      return { ...IDENTITY, scale: 1.02 + (a * 2.2 + 0.08) * (1 - e) };
    case 'spiral':
      return { ...IDENTITY, scale: 1.08 + a * 1.4 * e, rotate: dir * (0.07 * e - 0.035) };
    case 'push-pull': {
      const pp = Math.sin(p * Math.PI);
      return { ...IDENTITY, scale: 1.03 + a * 1.6 * pp };
    }
    case 'float-up': {
      const t = localT + idx * 1.7;
      return { ...IDENTITY, scale: 1.1 + a * 0.3 * e, translateY: a * 0.3 * (0.5 - e), translateX: a * 0.03 * Math.sin(t * 0.8), rotate: 0.004 * Math.sin(t * 0.6) };
    }
    case 'whip-settle': {
      const w = localT < 0.35 ? 1 - easeOut(localT / 0.35) : 0;
      return { ...IDENTITY, scale: 1.04 + a * 0.5 * e + w * 0.06, translateX: dir * 0.35 * w * w };
    }
    default:
      return kenBurnsTransform(move, localT, dur, a);
  }
}
