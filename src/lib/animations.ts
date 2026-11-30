import { AnimationDef, ClipAnimationConfig, AnimCategory } from '../types';

// ─────────────────────────────────────────────────────────────────
// Standalone animation engine.
//
// Every animation is a pure function of progress `p ∈ [0,1]` that returns a
// FrameTransform. The SAME function drives the live canvas preview and the
// MP4 export, so what you see is exactly what renders. No CapCut, no external
// assets — these are our own transforms.
//
// Convention:
//   • IN animations end at the identity transform at p = 1 (image "arrives").
//   • OUT animations start at the identity transform at p = 0 (image "leaves").
//   • COMBO animations run continuously across the clip (p = localTime/clipDur).
// ─────────────────────────────────────────────────────────────────

export interface FrameTransform {
  /** uniform scale about the clip centre (1 = fit/cover) */
  scale: number;
  /** horizontal shift as a fraction of canvas width (0 = centred) */
  translateX: number;
  /** vertical shift as a fraction of canvas height */
  translateY: number;
  /** rotation in radians */
  rotate: number;
  /** 0–1 */
  opacity: number;
}

export const IDENTITY: FrameTransform = {
  scale: 1, translateX: 0, translateY: 0, rotate: 0, opacity: 1,
};

// ─── Easing helpers ──────────────────────────────────────────────
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutBack = (t: number) => {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
const TAU = Math.PI * 2;

type AnimFn = (p: number) => Partial<FrameTransform>;

interface AnimEntry extends AnimationDef {
  fn: AnimFn;
}

// ─── IN animations (p: 0→1, identity at 1) ───────────────────────
const IN: AnimEntry[] = [
  a('fade-in', 'Fade In', ['Basic', 'Trending'], 0.6, (p) => ({ opacity: easeOut(p) })),
  a('zoom-in', 'Zoom In', ['Basic', 'Trending'], 0.7, (p) => ({ scale: lerp(1.35, 1, easeOut(p)), opacity: clamp01(p * 1.5) })),
  a('zoom-out-in', 'Zoom Out', ['Basic'], 0.7, (p) => ({ scale: lerp(0.6, 1, easeOut(p)), opacity: clamp01(p * 1.5) })),
  a('slide-left-in', 'Slide Left', ['Basic'], 0.6, (p) => ({ translateX: lerp(0.6, 0, easeOut(p)) })),
  a('slide-right-in', 'Slide Right', ['Basic'], 0.6, (p) => ({ translateX: lerp(-0.6, 0, easeOut(p)) })),
  a('slide-up-in', 'Slide Up', ['Basic'], 0.6, (p) => ({ translateY: lerp(0.6, 0, easeOut(p)) })),
  a('slide-down-in', 'Slide Down', ['Basic'], 0.6, (p) => ({ translateY: lerp(-0.6, 0, easeOut(p)) })),
  a('rotate-in', 'Rotate In', ['Light'], 0.7, (p) => ({ rotate: lerp(-0.35, 0, easeOut(p)), scale: lerp(0.8, 1, easeOut(p)), opacity: clamp01(p * 1.5) })),
  a('spin-in', 'Spin In', ['Glitch'], 0.7, (p) => ({ rotate: lerp(-TAU, 0, easeOut(p)), scale: lerp(0.4, 1, easeOut(p)), opacity: clamp01(p * 2) })),
  a('bounce-in', 'Bounce In', ['Trending'], 0.8, (p) => ({ scale: lerp(0.5, 1, easeOutBack(p)), opacity: clamp01(p * 2) })),
  a('mask-wipe-in', 'Reveal', ['Mask'], 0.7, (p) => ({ scale: lerp(1.12, 1, easeOut(p)), opacity: easeInOut(p) })),
  a('shake-in', 'Shake In', ['Glitch'], 0.6, (p) => ({ translateX: (1 - p) * 0.05 * Math.sin(p * 40), opacity: clamp01(p * 2), scale: lerp(1.1, 1, easeOut(p)) })),
  // ── More (CapCut / Filmora style, tuned for AI-story image channels) ──
  a('drop-in', 'Drop In', ['Trending'], 0.8, (p) => ({ translateY: lerp(-0.7, 0, easeOutBack(p)), opacity: clamp01(p * 2) })),
  a('rise-in', 'Rise Up', ['Trending', 'Cinematic'], 0.7, (p) => ({ translateY: lerp(0.4, 0, easeOut(p)), scale: lerp(1.08, 1, easeOut(p)), opacity: easeOut(p) })),
  a('expand-in', 'Expand', ['Basic'], 0.6, (p) => ({ scale: easeOut(p), opacity: clamp01(p * 2) })),
  a('zoom-blur-in', 'Zoom Blur In', ['Trending', 'Cinematic'], 0.5, (p) => ({ scale: lerp(1.9, 1, easeOut(p)), opacity: clamp01(p * 2.2) })),
  a('roll-in-left', 'Roll In', ['Light'], 0.7, (p) => ({ rotate: lerp(-0.7, 0, easeOut(p)), translateX: lerp(-0.5, 0, easeOut(p)), opacity: clamp01(p * 1.6) })),
  a('flash-in', 'Flash In', ['Glitch'], 0.5, (p) => ({ opacity: p < 0.3 ? p / 0.3 * 0.7 : clamp01(0.7 + (p - 0.3)), scale: lerp(1.05, 1, easeOut(p)) })),
  a('drift-in', 'Drift In', ['Cinematic'], 0.9, (p) => ({ translateX: lerp(0.12, 0, easeOut(p)), scale: 1.08, opacity: easeOut(p) })),
  a('skew-in', 'Tilt In', ['Light'], 0.6, (p) => ({ rotate: lerp(0.15, 0, easeOut(p)), scale: lerp(1.1, 1, easeOut(p)), opacity: clamp01(p * 1.6) })),
  // ── New batch ──
  a('pop-in', 'Pop In', ['Trending'], 0.6, (p) => ({ scale: lerp(0.7, 1, easeOutBack(p)), opacity: clamp01(p * 3) })),
  a('swing-in', 'Swing In', ['Light'], 0.7, (p) => ({ rotate: lerp(0.4, 0, easeOutBack(p)), scale: lerp(0.9, 1, easeOut(p)), opacity: clamp01(p * 2) })),
  a('zoom-rotate-in', 'Zoom Rotate In', ['Trending'], 0.7, (p) => ({ scale: lerp(0.5, 1, easeOut(p)), rotate: lerp(0.5, 0, easeOut(p)), opacity: clamp01(p * 1.6) })),
  a('glide-in-left', 'Glide In', ['Cinematic'], 0.9, (p) => ({ translateX: lerp(0.9, 0, easeInOut(p)), scale: 1.05 })),
  a('fly-in-tr', 'Fly In', ['Trending'], 0.7, (p) => ({ translateX: lerp(0.6, 0, easeOut(p)), translateY: lerp(-0.6, 0, easeOut(p)), scale: lerp(0.7, 1, easeOut(p)), opacity: clamp01(p * 1.6) })),
];

// ─── OUT animations (p: 0→1, identity at 0) ──────────────────────
const OUT: AnimEntry[] = [
  a('fade-out', 'Fade Out', ['Basic', 'Trending'], 0.6, (p) => ({ opacity: 1 - easeOut(p) })),
  a('zoom-in-out', 'Zoom In', ['Basic'], 0.7, (p) => ({ scale: lerp(1, 1.4, easeInOut(p)), opacity: 1 - clamp01(p * 1.3) })),
  a('zoom-out-out', 'Zoom Out', ['Basic', 'Trending'], 0.7, (p) => ({ scale: lerp(1, 0.55, easeInOut(p)), opacity: 1 - clamp01(p * 1.3) })),
  a('slide-left-out', 'Slide Left', ['Basic'], 0.6, (p) => ({ translateX: lerp(0, -0.6, easeInOut(p)) })),
  a('slide-right-out', 'Slide Right', ['Basic'], 0.6, (p) => ({ translateX: lerp(0, 0.6, easeInOut(p)) })),
  a('slide-up-out', 'Slide Up', ['Basic'], 0.6, (p) => ({ translateY: lerp(0, -0.6, easeInOut(p)) })),
  a('slide-down-out', 'Slide Down', ['Basic'], 0.6, (p) => ({ translateY: lerp(0, 0.6, easeInOut(p)) })),
  a('rotate-out', 'Rotate Out', ['Light'], 0.7, (p) => ({ rotate: lerp(0, 0.35, easeInOut(p)), scale: lerp(1, 0.8, easeInOut(p)), opacity: 1 - clamp01(p * 1.3) })),
  a('spin-out', 'Spin Out', ['Glitch'], 0.7, (p) => ({ rotate: lerp(0, TAU, easeInOut(p)), scale: lerp(1, 0.4, easeInOut(p)), opacity: 1 - clamp01(p * 1.5) })),
  a('mask-wipe-out', 'Conceal', ['Mask'], 0.7, (p) => ({ scale: lerp(1, 1.12, easeInOut(p)), opacity: 1 - easeInOut(p) })),
  // ── More ──
  a('drop-out', 'Drop Out', ['Trending'], 0.7, (p) => ({ translateY: lerp(0, 0.7, easeInOut(p)), opacity: 1 - clamp01(p * 1.4) })),
  a('rise-out', 'Rise Out', ['Cinematic'], 0.7, (p) => ({ translateY: lerp(0, -0.4, easeInOut(p)), scale: lerp(1, 1.08, easeInOut(p)), opacity: 1 - easeInOut(p) })),
  a('expand-out', 'Expand Out', ['Basic'], 0.6, (p) => ({ scale: lerp(1, 1.8, easeInOut(p)), opacity: 1 - clamp01(p * 1.4) })),
  a('zoom-blur-out', 'Zoom Blur Out', ['Trending', 'Cinematic'], 0.5, (p) => ({ scale: lerp(1, 1.9, easeInOut(p)), opacity: 1 - clamp01(p * 2.2) })),
  a('roll-out-right', 'Roll Out', ['Light'], 0.7, (p) => ({ rotate: lerp(0, 0.7, easeInOut(p)), translateX: lerp(0, 0.5, easeInOut(p)), opacity: 1 - clamp01(p * 1.6) })),
  a('drift-out', 'Drift Out', ['Cinematic'], 0.9, (p) => ({ translateX: lerp(0, -0.12, easeInOut(p)), scale: 1.08, opacity: 1 - easeInOut(p) })),
  // ── New batch ──
  a('pop-out', 'Pop Out', ['Trending'], 0.6, (p) => ({ scale: lerp(1, 0.7, easeInOut(p)), opacity: 1 - clamp01(p * 2) })),
  a('swing-out', 'Swing Out', ['Light'], 0.7, (p) => ({ rotate: lerp(0, 0.4, easeInOut(p)), scale: lerp(1, 0.9, easeInOut(p)), opacity: 1 - clamp01(p * 1.6) })),
  a('zoom-rotate-out', 'Zoom Rotate Out', ['Trending'], 0.7, (p) => ({ scale: lerp(1, 0.5, easeInOut(p)), rotate: lerp(0, 0.5, easeInOut(p)), opacity: 1 - clamp01(p * 1.6) })),
  a('glide-out-right', 'Glide Out', ['Cinematic'], 0.9, (p) => ({ translateX: lerp(0, -0.9, easeInOut(p)), scale: 1.05 })),
  a('fly-out-tr', 'Fly Out', ['Trending'], 0.7, (p) => ({ translateX: lerp(0, 0.6, easeInOut(p)), translateY: lerp(0, -0.6, easeInOut(p)), scale: lerp(1, 0.7, easeInOut(p)), opacity: 1 - clamp01(p * 1.6) })),
];

// ─── COMBO animations (continuous across the whole clip) ─────────
const COMBO: AnimEntry[] = [
  a('kenburns-zoom-in', 'Zoom 1', ['Trending', 'Camera'], 0, (p) => ({ scale: lerp(1.0, 1.18, p) })),
  a('kenburns-zoom-out', 'Zoom 2', ['Trending', 'Camera'], 0, (p) => ({ scale: lerp(1.18, 1.0, p) })),
  a('kenburns-pan-r', 'Pan Right', ['Camera'], 0, (p) => ({ scale: 1.15, translateX: lerp(-0.06, 0.06, p) })),
  a('kenburns-pan-l', 'Pan Left', ['Camera'], 0, (p) => ({ scale: 1.15, translateX: lerp(0.06, -0.06, p) })),
  a('kenburns-pan-u', 'Pan Up', ['Camera'], 0, (p) => ({ scale: 1.15, translateY: lerp(0.06, -0.06, p) })),
  a('rock-vertical', 'Rock Vertically', ['Trending', 'Camera'], 0, (p) => ({ scale: 1.1, translateY: 0.03 * Math.sin(p * TAU * 1.5) })),
  a('rock-horizontal', 'Rock Horizontally', ['Camera'], 0, (p) => ({ scale: 1.1, translateX: 0.03 * Math.sin(p * TAU * 1.5) })),
  a('pulse', 'Pulse', ['Light'], 0, (p) => ({ scale: 1 + 0.05 * Math.sin(p * TAU * 3) })),
  a('sway', 'Sway', ['Light'], 0, (p) => ({ scale: 1.06, rotate: 0.03 * Math.sin(p * TAU) })),
  a('breathe', 'Breathe', ['Light'], 0, (p) => ({ scale: 1.05 + 0.05 * (0.5 - 0.5 * Math.cos(p * TAU * 2)) })),
  a('shake', 'Shake', ['Glitch'], 0, (p) => ({ scale: 1.06, translateX: 0.008 * Math.sin(p * 90), translateY: 0.008 * Math.cos(p * 83) })),
  a('spin-slow', 'Spin', ['Glitch', 'Camera'], 0, (p) => ({ scale: 1.15, rotate: p * 0.2 })),
  // ── Ken-Burns variants + cinematic moves (the staples for AI-story videos) ──
  a('kb-tl-br', 'Zoom TL→BR', ['Cinematic', 'Camera'], 0, (p) => ({ scale: lerp(1.06, 1.22, p), translateX: lerp(0.05, -0.05, p), translateY: lerp(0.05, -0.05, p) })),
  a('kb-tr-bl', 'Zoom TR→BL', ['Cinematic', 'Camera'], 0, (p) => ({ scale: lerp(1.06, 1.22, p), translateX: lerp(-0.05, 0.05, p), translateY: lerp(0.05, -0.05, p) })),
  a('kb-out-slow', 'Slow Pull-Out', ['Cinematic', 'Camera'], 0, (p) => ({ scale: lerp(1.25, 1.05, p) })),
  a('kb-in-slow', 'Slow Push-In', ['Cinematic', 'Camera'], 0, (p) => ({ scale: lerp(1.02, 1.16, p) })),
  a('float', 'Float', ['Cinematic', 'Light'], 0, (p) => ({ scale: 1.1, translateY: 0.02 * Math.sin(p * TAU) })),
  a('drift-cine', 'Cinematic Drift', ['Cinematic', 'Camera'], 0, (p) => ({ scale: 1.14, translateX: lerp(-0.05, 0.05, p), translateY: lerp(0.02, -0.02, p) })),
  a('heartbeat', 'Heartbeat', ['Light'], 0, (p) => ({ scale: 1.05 + 0.03 * Math.max(0, Math.sin(p * TAU * 4)) })),
  a('parallax', 'Parallax', ['3D', 'Camera'], 0, (p) => ({ scale: 1.16, translateX: 0.06 * Math.sin(p * TAU * 0.5), rotate: 0.01 * Math.sin(p * TAU) })),
  // ── New batch (cinematic image moves) ──
  a('glide-pan-lr', 'Glide Pan', ['Cinematic', 'Camera'], 0, (p) => ({ scale: 1.18, translateX: lerp(-0.08, 0.08, easeInOut(p)) })),
  a('glide-diag', 'Diagonal Glide', ['Cinematic', 'Camera'], 0, (p) => ({ scale: 1.2, translateX: lerp(-0.06, 0.06, easeInOut(p)), translateY: lerp(-0.04, 0.04, easeInOut(p)) })),
  a('orbit', 'Orbit', ['3D', 'Camera'], 0, (p) => ({ scale: 1.16, translateX: 0.05 * Math.sin(p * TAU), translateY: 0.05 * Math.cos(p * TAU) })),
  a('zoom-rotate', 'Zoom Rotate', ['Cinematic'], 0, (p) => ({ scale: lerp(1.05, 1.2, p), rotate: lerp(-0.03, 0.03, p) })),
  a('pendulum', 'Pendulum', ['Light', '3D'], 0, (p) => ({ scale: 1.1, rotate: 0.05 * Math.sin(p * TAU) })),
  a('vertigo', 'Dolly Zoom', ['Cinematic', '3D'], 0, (p) => ({ scale: lerp(1.02, 1.3, easeInOut(p)) })),
  a('ripple-zoom', 'Ripple Zoom', ['Light'], 0, (p) => ({ scale: 1.1 + 0.04 * Math.sin(p * TAU * 2) })),
  a('push-in-tl', 'Push-In Corner', ['Cinematic', 'Camera'], 0, (p) => ({ scale: lerp(1.02, 1.2, p), translateX: lerp(0, -0.05, p), translateY: lerp(0, -0.05, p) })),
];

function a(id: string, name: string, tags: string[], defaultDuration: number, fn: AnimFn): AnimEntry {
  // category is a placeholder here; the real value is stamped on below per-array.
  return { id, name, tags, defaultDuration, fn, category: 'in' };
}

// Stamp the real category onto each entry.
IN.forEach((e) => (e.category = 'in'));
OUT.forEach((e) => (e.category = 'out'));
COMBO.forEach((e) => (e.category = 'combo'));

const ALL: AnimEntry[] = [...IN, ...OUT, ...COMBO];
const BY_ID = new Map<string, AnimEntry>(ALL.map((e) => [e.id, e]));

/** The "None" pseudo-entry, used to clear a slot in the UI. */
export const NONE_ID = '__none__';

export function catalogFor(category: AnimCategory): AnimationDef[] {
  return ALL.filter((e) => e.category === category).map(stripFn);
}

/** Every animation across all categories (for building a favorites list). */
export function allAnims(): AnimationDef[] {
  return ALL.map(stripFn);
}

export function animCategory(id: string): AnimCategory | null {
  return BY_ID.get(id)?.category ?? null;
}

export function allTags(category: AnimCategory): string[] {
  const set = new Set<string>();
  for (const e of ALL) if (e.category === category) e.tags.forEach((t) => set.add(t));
  return ['All', ...Array.from(set)];
}

export function getAnim(id: string): AnimationDef | null {
  const e = BY_ID.get(id);
  return e ? stripFn(e) : null;
}

export function animName(id: string | undefined): string {
  if (!id) return 'None';
  return BY_ID.get(id)?.name || 'None';
}

// ─── Taste guard ─────────────────────────────────────────────────
// Spins, wobbles, flashes and bounces read as cheap "auto-edit" when they are
// sprinkled over every image. Random picks skip these unless the user asks.
export const FLASHY_IDS = new Set([
  'spin-in', 'spin-out', 'spin-slow', 'shake-in', 'shake', 'flash-in',
  'roll-in-left', 'roll-out-right', 'swing-in', 'swing-out',
  'zoom-rotate-in', 'zoom-rotate-out', 'zoom-rotate', 'pendulum', 'orbit',
  'fly-in-tr', 'fly-out-tr', 'bounce-in', 'drop-in', 'drop-out',
  'expand-in', 'expand-out', 'rotate-in', 'rotate-out',
  'pulse', 'heartbeat', 'ripple-zoom',
]);

export function isFlashy(id: string): boolean { return FLASHY_IDS.has(id); }

/** Clean pool for a slot: everything except the gimmicky moves. */
export function cleanPool(category: AnimCategory): string[] {
  return ALL.filter((e) => e.category === category && !FLASHY_IDS.has(e.id)).map((e) => e.id);
}

// ─── Pro looks ───────────────────────────────────────────────────
// Ordered sets of moves that editors actually cut documentaries / stories
// with: slow, motivated camera moves that alternate direction so no two
// images back to back move the same way. Applied as a sequence (img1 = move
// 1, img2 = move 2 …), so they never change image timing.
export interface ProLook {
  id: string;
  name: string;
  desc: string;
  moves: { slot: AnimCategory; animId: string }[];
}

const combo = (...ids: string[]) => ids.map((animId) => ({ slot: 'combo' as AnimCategory, animId }));

export const PRO_LOOKS: ProLook[] = [
  { id: 'doc-kenburns', name: 'Documentary Ken Burns', desc: 'Push in, pan right, pull out, pan left', moves: combo('kb-in-slow', 'kenburns-pan-r', 'kb-out-slow', 'kenburns-pan-l') },
  { id: 'true-crime', name: 'True Crime Slow Push', desc: 'Slow push-ins and drifts that build tension', moves: combo('kb-in-slow', 'drift-cine', 'push-in-tl', 'kb-out-slow') },
  { id: 'cinematic', name: 'Cinematic Glide', desc: 'Diagonal glides, push-in, glide pan, dolly zoom', moves: combo('glide-diag', 'kb-in-slow', 'glide-pan-lr', 'vertigo') },
  { id: 'ai-story', name: 'Story Zoom In / Out', desc: 'Zoom in, zoom out and corner zooms, alternating', moves: combo('kenburns-zoom-in', 'kenburns-zoom-out', 'kb-tl-br', 'kb-tr-bl') },
  { id: 'history', name: 'History Archive', desc: 'Tilt up over photos, slow push and pull', moves: combo('kenburns-pan-u', 'kb-in-slow', 'drift-cine', 'kb-out-slow') },
  { id: 'calm', name: 'Calm & Dreamy', desc: 'Gentle float and slow drift', moves: combo('float', 'kb-in-slow', 'drift-cine', 'kb-out-slow') },
  { id: 'news', name: 'News / Explainer', desc: 'Short clean slides in from alternating sides', moves: [
    { slot: 'in', animId: 'slide-left-in' }, { slot: 'in', animId: 'rise-in' }, { slot: 'in', animId: 'slide-right-in' }, { slot: 'in', animId: 'zoom-in' },
  ] },
  { id: 'shorts', name: 'Shorts Punch', desc: 'Fast zoom-blur and pop entrances for Reels / Shorts', moves: [
    { slot: 'in', animId: 'zoom-blur-in' }, { slot: 'in', animId: 'pop-in' }, { slot: 'in', animId: 'zoom-in' }, { slot: 'in', animId: 'slide-up-in' },
  ] },
];

function stripFn(e: AnimEntry): AnimationDef {
  const { fn, ...def } = e;
  return def;
}

// ─── Transform composition ───────────────────────────────────────

function merge(base: FrameTransform, part: Partial<FrameTransform>): FrameTransform {
  return {
    scale: base.scale * (part.scale ?? 1),
    translateX: base.translateX + (part.translateX ?? 0),
    translateY: base.translateY + (part.translateY ?? 0),
    rotate: base.rotate + (part.rotate ?? 0),
    opacity: base.opacity * (part.opacity ?? 1),
  };
}

/**
 * Compute the composite transform for a clip at `localTime` seconds into a clip
 * of length `clipDur` seconds, given its animation config. A `combo` animation
 * (if present) takes over the whole clip; otherwise `in` plays at the start and
 * `out` plays at the end.
 */
export function computeTransform(
  cfg: ClipAnimationConfig | undefined,
  localTime: number,
  clipDur: number,
): FrameTransform {
  if (!cfg || clipDur <= 0) return IDENTITY;
  let t: FrameTransform = { ...IDENTITY };

  if (cfg.combo && cfg.combo.animId !== NONE_ID) {
    const e = BY_ID.get(cfg.combo.animId);
    if (e) {
      // Combo runs across its (speed-adjusted) window, then holds the final
      // pose for the rest of the clip. Faster speed → shorter window.
      const base = cfg.combo.fullDuration ? clipDur : Math.min(cfg.combo.duration || clipDur, clipDur);
      const window = Math.min(clipDur, base / spd(cfg.combo));
      const p = window > 0 ? clamp01(localTime / window) : 0;
      t = merge(t, e.fn(p));
    }
    return t;
  }

  if (cfg.in && cfg.in.animId !== NONE_ID) {
    const e = BY_ID.get(cfg.in.animId);
    if (e) {
      const inDur = (cfg.in.fullDuration ? clipDur : Math.min(cfg.in.duration, clipDur)) / spd(cfg.in);
      if (inDur > 0 && localTime < inDur) {
        t = merge(t, e.fn(clamp01(localTime / inDur)));
      }
    }
  }

  if (cfg.out && cfg.out.animId !== NONE_ID) {
    const e = BY_ID.get(cfg.out.animId);
    if (e) {
      const outDur = (cfg.out.fullDuration ? clipDur : Math.min(cfg.out.duration, clipDur)) / spd(cfg.out);
      if (outDur > 0 && localTime > clipDur - outDur) {
        t = merge(t, e.fn(clamp01(1 - (clipDur - localTime) / outDur)));
      }
    }
  }

  return t;
}

/** Speed multiplier of an animation slot, clamped to a sane range. */
function spd(a: { speed?: number }): number {
  const s = a.speed || 1;
  return s < 0.1 ? 0.1 : s > 5 ? 5 : s;
}

/**
 * Does this clip's animation config request more time than the clip has?
 * Used to highlight clips that need manual duration adjustment (never forced).
 */
export function isOverDuration(cfg: ClipAnimationConfig | undefined, clipDur: number): boolean {
  if (!cfg || clipDur <= 0) return false;
  const inDur = cfg.in && !cfg.in.fullDuration && cfg.in.animId !== NONE_ID ? cfg.in.duration / spd(cfg.in) : 0;
  const outDur = cfg.out && !cfg.out.fullDuration && cfg.out.animId !== NONE_ID ? cfg.out.duration / spd(cfg.out) : 0;
  if (inDur > clipDur + 1e-6) return true;
  if (outDur > clipDur + 1e-6) return true;
  if (inDur + outDur > clipDur + 1e-6) return true;
  return false;
}

/** Whether a config has any active animation. */
export function hasAnimation(cfg: ClipAnimationConfig | undefined): boolean {
  if (!cfg) return false;
  const active = (x?: { animId: string }) => !!x && x.animId !== NONE_ID;
  return active(cfg.in) || active(cfg.out) || active(cfg.combo);
}
