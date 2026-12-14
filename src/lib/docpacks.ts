// Documentary packs — "Documentary 1, 2, 3 …". Each pack is a complete
// graphic identity with its OWN way of moving: fonts, colours, decoration,
// background treatment and text entrance (snap, word-by-word, typewriter,
// mask rise, colour block, focus pull, glitch, film burn, HUD scan, chalk).
// Every pack has the same 8 kinds of graphics — intro, chapter, name/place,
// big number, statement, date, quote, outro — so a style can place them on
// the script's own moments. Same renderer for preview and export.
import type { TemplateDef, TemplateDrawArgs } from './templates';
import { font, wrap, clamp01, EASINGS } from './templates';

type D = TemplateDrawArgs;
type Ctx = D['ctx'];

export type PackEnter = 'snap' | 'word' | 'letter' | 'type' | 'mask' | 'block' | 'blur' | 'glitch' | 'burn' | 'scan';
export type PackMotif = 'none' | 'bar' | 'brackets' | 'underline' | 'box' | 'frame' | 'grid' | 'scan' | 'chalk' | 'stamp' | 'marker';
export type PackBg = 'black' | 'darken' | 'navy' | 'paper' | 'scrim' | 'charcoal' | 'felt';

export interface DocPack {
  n: number;
  id: string;
  name: string;
  desc: string;
  /** main text colour, accent (key words, numbers), second accent */
  ink: string; accent: string; accent2: string;
  family: string; weight: number; upper: boolean; track: number;
  /** secondary (small) text */
  family2: string; weight2: number;
  enter: PackEnter;
  motif: PackMotif;
  /** background for full-frame cards (intro / chapter / statement / quote / outro) */
  bg: PackBg;
  /** editing style that comes with the pack */
  style: {
    grade: string; look: string; tplAnim: string; caption: string;
    pacing: 'documentary' | 'every-cut' | 'hard-cut'; shotLength: number;
    motion: string; moves: string[]; transitions: string[]; flavor: string; amount: number; punchIn: boolean;
  };
}

const HEAVY = '"Segoe UI Black", "Arial Black", Montserrat, "Segoe UI", sans-serif';
const SANS = '"Segoe UI", Inter, Arial, sans-serif';
const LIGHT = '"Segoe UI Light", "Segoe UI", "Helvetica Neue", Arial, sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';
const DIDOT = 'Didot, "Bodoni MT", Georgia, serif';
const MONO = '"Courier New", Courier, monospace';
const COND = '"Bahnschrift Condensed", Bahnschrift, Impact, "Arial Narrow", sans-serif';
const CHALK = '"Segoe Print", "Comic Sans MS", "Segoe UI", sans-serif';

const CALM = ['documentary', 'slow-reveal', 'tilt-up', 'diagonal-drift', 'parallax', 'push-pull', 'tilt-down', 'storytelling', 'cinematic', 'slideshow'];

export const DOC_PACKS: DocPack[] = [
  { n: 1, id: 'explorer', name: 'Explorer', desc: 'White heavy caps, one orange word, snap-in titles on black, target rings — modern YouTube documentary',
    ink: '#ffffff', accent: '#ff8a2a', accent2: '#e63946', family: HEAVY, weight: 900, upper: true, track: 0, family2: SANS, weight2: 700,
    enter: 'snap', motif: 'none', bg: 'black',
    style: { grade: 'explorer', look: 'explorer-doc', tplAnim: 'builtin', caption: 'callout', pacing: 'hard-cut', shotLength: 3, motion: 'documentary', moves: CALM, transitions: ['fade-black', 'dissolve'], flavor: 'documentary', amount: 0.09, punchIn: false } },
  { n: 2, id: 'expedition', name: 'Expedition', desc: 'Navy panels, amber numbers that roll like an odometer, bracket corners — mountains, oceans, journeys',
    ink: '#ffffff', accent: '#f2a900', accent2: '#ff3b3b', family: SANS, weight: 800, upper: true, track: 0.08, family2: SANS, weight2: 600,
    enter: 'word', motif: 'brackets', bg: 'navy',
    style: { grade: 'cold-archive', look: 'nat-geo', tplAnim: 'builtin', caption: 'callout-low', pacing: 'hard-cut', shotLength: 3.5, motion: 'slow-reveal', moves: CALM, transitions: ['fade-black', 'dissolve'], flavor: 'cinematic', amount: 0.08, punchIn: false } },
  { n: 3, id: 'chalkboard', name: 'Chalkboard Science', desc: 'Charcoal board, hand-written labels, lines that rise out of a mask, cyan + red — explainers',
    ink: '#f4f4f0', accent: '#4dd9ff', accent2: '#ff4d4d', family: HEAVY, weight: 900, upper: true, track: 0.02, family2: CHALK, weight2: 400,
    enter: 'mask', motif: 'chalk', bg: 'charcoal',
    style: { grade: 'dark-moody', look: 'modern-clean', tplAnim: 'builtin', caption: 'callout', pacing: 'hard-cut', shotLength: 3, motion: 'parallax', moves: CALM, transitions: ['flash-black', 'dissolve'], flavor: 'tech', amount: 0.08, punchIn: true } },
  { n: 4, id: 'case-files', name: 'Case Files', desc: 'Typewriter text with a cursor, red stamps, evidence boxes — true crime & investigations',
    ink: '#f1efe9', accent: '#ff2e2e', accent2: '#ffd400', family: MONO, weight: 700, upper: true, track: 0.04, family2: MONO, weight2: 400,
    enter: 'type', motif: 'stamp', bg: 'darken',
    style: { grade: 'dark-moody', look: 'true-crime', tplAnim: 'builtin', caption: 'typewriter', pacing: 'documentary', shotLength: 3.5, motion: 'slow-reveal', moves: ['slow-reveal', 'documentary', 'push-pull', 'vertigo', 'tilt-down', 'diagonal-drift', 'handheld', 'cinematic', 'tilt-up', 'parallax'], transitions: ['film-burn', 'fade-black', 'dissolve'], flavor: 'true-crime', amount: 0.09, punchIn: true } },
  { n: 5, id: 'archive', name: 'Archive Film', desc: 'Sepia serif titles that burn in like old film, frame lines, dates — history',
    ink: '#f3e6c8', accent: '#d9a441', accent2: '#8c2f1f', family: SERIF, weight: 700, upper: false, track: 0.01, family2: SERIF, weight2: 400,
    enter: 'burn', motif: 'frame', bg: 'paper',
    style: { grade: 'sepia-1900', look: 'national-archive', tplAnim: 'builtin', caption: 'doc-serif', pacing: 'documentary', shotLength: 4, motion: 'documentary', moves: CALM, transitions: ['film-burn', 'dissolve', 'fade-black'], flavor: 'documentary', amount: 0.07, punchIn: false } },
  { n: 6, id: 'prestige', name: 'Prestige Streaming', desc: 'Elegant Didot titles that pull into focus, wide letter-spacing, letterbox — premium docuseries',
    ink: '#ffffff', accent: '#e50914', accent2: '#d4af37', family: DIDOT, weight: 400, upper: true, track: 0.18, family2: SANS, weight2: 500,
    enter: 'blur', motif: 'underline', bg: 'black',
    style: { grade: 'dark-moody', look: 'cinematic-epic', tplAnim: 'builtin', caption: 'letterbox', pacing: 'documentary', shotLength: 4, motion: 'cinematic', moves: ['cinematic', 'parallax', 'slow-reveal', 'documentary', 'diagonal-drift', 'push-pull', 'tilt-up', 'vertigo', 'storytelling', 'tilt-down'], transitions: ['fade-black', 'dissolve', 'light-leak'], flavor: 'cinematic', amount: 0.08, punchIn: false } },
  { n: 7, id: 'newsroom', name: 'Newsroom', desc: 'Colour blocks wipe across and leave the text behind, bold condensed type — news & current affairs',
    ink: '#ffffff', accent: '#1e88ff', accent2: '#ffcc00', family: COND, weight: 700, upper: true, track: 0.01, family2: SANS, weight2: 600,
    enter: 'block', motif: 'bar', bg: 'scrim',
    style: { grade: 'teal-orange', look: 'modern-clean', tplAnim: 'builtin', caption: 'callout-low', pacing: 'hard-cut', shotLength: 3, motion: 'news', moves: ['news', 'documentary', 'slideshow', 'parallax', 'push-pull', 'tilt-up', 'diagonal-drift', 'cinematic', 'slow-reveal', 'storytelling'], transitions: ['wipe-left', 'fade-black'], flavor: 'news', amount: 0.07, punchIn: true } },
  { n: 8, id: 'nature-calm', name: 'Nature Calm', desc: 'Thin white type that rises softly letter by letter, long dissolves, slow moves — calm nature films',
    ink: '#ffffff', accent: '#bfe3b4', accent2: '#ffd9a0', family: LIGHT, weight: 300, upper: true, track: 0.22, family2: LIGHT, weight2: 300,
    enter: 'letter', motif: 'underline', bg: 'scrim',
    style: { grade: 'golden-hour', look: 'nat-geo', tplAnim: 'builtin', caption: 'minimal', pacing: 'documentary', shotLength: 4.5, motion: 'slow-reveal', moves: ['slow-reveal', 'documentary', 'float-up', 'tilt-up', 'diagonal-drift', 'parallax', 'storytelling', 'slideshow', 'tilt-down', 'cinematic'], transitions: ['dissolve', 'light-leak'], flavor: 'calm', amount: 0.06, punchIn: false } },
  { n: 9, id: 'dark-mystery', name: 'Dark Mystery', desc: 'Black frames, text that glitches in with an RGB split, red key words — mysteries & horror',
    ink: '#eaeaea', accent: '#ff1f3d', accent2: '#7df9ff', family: HEAVY, weight: 900, upper: true, track: 0.04, family2: MONO, weight2: 400,
    enter: 'glitch', motif: 'box', bg: 'black',
    style: { grade: 'dark-moody', look: 'horror', tplAnim: 'builtin', caption: 'glitch', pacing: 'hard-cut', shotLength: 3, motion: 'vertigo', moves: ['vertigo', 'slow-reveal', 'handheld', 'push-pull', 'documentary', 'tilt-down', 'cinematic', 'diagonal-drift', 'parallax', 'tilt-up'], transitions: ['flash-black', 'fade-black', 'rgb-split'], flavor: 'horror', amount: 0.09, punchIn: true } },
  { n: 10, id: 'hud', name: 'Future HUD', desc: 'Cyan heads-up display: a scan line reveals the text, grid, corner marks — space, tech, future',
    ink: '#e8fbff', accent: '#35e0ff', accent2: '#ff9f0a', family: COND, weight: 700, upper: true, track: 0.12, family2: MONO, weight2: 400,
    enter: 'scan', motif: 'grid', bg: 'navy',
    style: { grade: 'cold-archive', look: 'modern-clean', tplAnim: 'builtin', caption: 'callout', pacing: 'hard-cut', shotLength: 3, motion: 'parallax', moves: ['parallax', 'orbit', 'slow-reveal', 'documentary', 'push-pull', 'diagonal-drift', 'tilt-up', 'cinematic', 'vertigo', 'storytelling'], transitions: ['zoom-through', 'fade-black'], flavor: 'tech', amount: 0.09, punchIn: true } },
  { n: 11, id: 'history-desk', name: 'History Desk', desc: 'Photos and clippings on a dark felt desk, typewriter text, red editor’s marker circles and underlines — history deep-dives',
    ink: '#f2f2ee', accent: '#d32f2f', accent2: '#f2f2ee', family: SANS, weight: 800, upper: true, track: 0.02, family2: MONO, weight2: 400,
    enter: 'type', motif: 'marker', bg: 'felt',
    style: { grade: 'cold-archive', look: 'history-desk', tplAnim: 'builtin', caption: 'callout-red', pacing: 'hard-cut', shotLength: 3, motion: 'documentary', moves: ['documentary', 'slow-reveal', 'parallax', 'diagonal-drift', 'tilt-up', 'push-pull', 'slideshow', 'tilt-down', 'cinematic', 'storytelling'], transitions: ['fade-black', 'dissolve', 'light-leak'], flavor: 'true-crime', amount: 0.09, punchIn: false } },
];

/** Dark felt / linen desk surface (History Desk). */
// The felt texture never changes for a frame size: it is painted once
// (1400 fibres + a vignette) and then placed with one drawImage per frame.
let feltCache: { W: number; H: number; c: OffscreenCanvas | HTMLCanvasElement } | null = null;
export function feltDesk(ctx: Ctx, W: number, H: number, a = 1) {
  if (a <= 0) return;
  try {
    if (!feltCache || feltCache.W !== W || feltCache.H !== H) {
      const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W, H) : Object.assign(document.createElement('canvas'), { width: W, height: H });
      feltPaint((c as any).getContext('2d') as Ctx, W, H, 1);
      feltCache = { W, H, c };
    }
    ctx.save(); ctx.globalAlpha *= a;
    ctx.drawImage(feltCache.c as CanvasImageSource, 0, 0, W, H);
    ctx.restore();
  } catch { feltPaint(ctx, W, H, a); }
}
function feltPaint(ctx: Ctx, W: number, H: number, a: number) {
  ctx.fillStyle = `rgba(26,36,33,${a})`; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.globalAlpha = a;
  for (let i = 0; i < 1400; i++) {
    const x = hash(i * 3.1) * W, y = hash(i * 7.7 + 1) * H, l = 2 + hash(i + 4) * 6;
    ctx.fillStyle = hash(i + 9) > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect(x, y, l, 1);
  }
  const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.max(W, H) * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.6)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

export type PackKind = 'intro' | 'chapter' | 'label' | 'stat' | 'statement' | 'date' | 'quote' | 'outro';
export const PACK_KINDS: PackKind[] = ['intro', 'chapter', 'label', 'stat', 'statement', 'date', 'quote', 'outro'];
export const packTemplateId = (p: DocPack, k: PackKind) => `pk${p.n}-${k}`;
export const packById = (id?: string) => DOC_PACKS.find((p) => p.id === id || `pack-${p.n}` === id);

// ─── helpers ─────────────────────────────────────────────────────
const eo = (x: number) => EASINGS.easeOut(clamp01(x));
const expo = (x: number) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp01(x)));
const back = (x: number) => EASINGS.back(clamp01(x));
const hash = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

function setFont(ctx: Ctx, P: DocPack, px: number, small = false): string {
  font(ctx, small ? P.weight2 : P.weight, px, small ? P.family2 : P.family);
  const ls = `${Math.round(px * (small ? Math.min(0.12, P.track + 0.04) : P.track))}px`;
  (ctx as any).letterSpacing = ls;
  return ls;
}
const unset = (ctx: Ctx) => { (ctx as any).letterSpacing = '0px'; };

// ─── blur entrance, drawn small ───────────────────────────────────
// A css blur filter set on the frame itself makes the canvas blur a
// full-frame layer for every word: up to 1.7 s per 1080p frame when the
// drawing is done in software (export workers). Instead the line is drawn
// sharp into a scratch canvas just big enough for it, blurred there, and
// placed on the frame — same look, a few milliseconds.
type Scratch = OffscreenCanvas | HTMLCanvasElement;
const scratchCanvases: Scratch[] = [];
function scratchCanvas(i: number, w: number, h: number): Scratch {
  let c = scratchCanvases[i];
  if (!c) {
    c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
    scratchCanvases[i] = c;
  }
  if (c.width < w || c.height < h) { c.width = Math.max(c.width, w); c.height = Math.max(c.height, h); }
  return c;
}
interface BlurLayer { g: Ctx; bx: number; by: number; bw: number; bh: number; cw: number; ch: number; k: number }
function blurBegin(ctx: Ctx, x: number, y: number, w: number, h: number, spacing: string): BlurLayer | null {
  const m = ctx.getTransform();
  const k = Math.hypot(m.a, m.b);
  if (!(k > 0.05) || Math.abs(m.b) > 1e-6 || Math.abs(m.c) > 1e-6) return null; // rotated / skewed: keep the plain filter
  // pixel-aligned box in device space
  const dx0 = Math.floor(m.e + x * k), dy0 = Math.floor(m.f + y * m.d), dx1 = Math.ceil(m.e + (x + w) * k), dy1 = Math.ceil(m.f + (y + h) * m.d);
  const cw = Math.max(1, dx1 - dx0), ch = Math.max(1, dy1 - dy0);
  if (cw > 8192 || ch > 8192) return null;
  const c = scratchCanvas(0, cw, ch);
  const g = (c as any).getContext('2d') as Ctx;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, cw, ch);
  g.setTransform(k, 0, 0, m.d, m.e - dx0, m.f - dy0);
  // (spacing is passed in: Chrome reads letterSpacing back as '' inside save())
  g.font = ctx.font; (g as any).letterSpacing = spacing;
  g.textBaseline = ctx.textBaseline; g.textAlign = ctx.textAlign;
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; (g as any).filter = 'none';
  return { g, bx: dx0, by: dy0, bw: cw, bh: ch, cw, ch, k };
}
function blurEnd(ctx: Ctx, L: BlurLayer, blurPx: number) {
  const c1 = scratchCanvases[0];
  const c2 = scratchCanvas(1, L.cw, L.ch);
  const g2 = (c2 as any).getContext('2d') as Ctx;
  g2.setTransform(1, 0, 0, 1, 0, 0);
  g2.clearRect(0, 0, L.cw, L.ch);
  (g2 as any).filter = `blur(${blurPx.toFixed(1)}px)`;
  g2.drawImage(c1 as CanvasImageSource, 0, 0, L.cw, L.ch, 0, 0, L.cw, L.ch);
  (g2 as any).filter = 'none';
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.shadowColor = 'transparent';
  ctx.drawImage(c2 as CanvasImageSource, 0, 0, L.cw, L.ch, L.bx, L.by, L.bw, L.bh);
  ctx.restore();
}

/** Full-frame card background in the pack's treatment. */
function background(ctx: Ctx, P: DocPack, W: number, H: number, k: number, strong = true) {
  const a = clamp01(k);
  switch (P.bg) {
    case 'black': ctx.fillStyle = `rgba(0,0,0,${(strong ? 0.92 : 0.6) * a})`; ctx.fillRect(0, 0, W, H); break;
    case 'darken': ctx.fillStyle = `rgba(8,6,6,${(strong ? 0.72 : 0.5) * a})`; ctx.fillRect(0, 0, W, H); break;
    case 'navy': {
      const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, `rgba(11,17,24,${(strong ? 0.94 : 0.62) * a})`); g.addColorStop(1, `rgba(13,29,58,${(strong ? 0.94 : 0.62) * a})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); break;
    }
    case 'charcoal': {
      ctx.fillStyle = `rgba(30,30,30,${(strong ? 0.95 : 0.65) * a})`; ctx.fillRect(0, 0, W, H);
      // chalk dust
      ctx.fillStyle = `rgba(255,255,255,${0.035 * a})`;
      for (let i = 0; i < 90; i++) ctx.fillRect(hash(i) * W, hash(i + 50) * H, 2 + hash(i + 9) * W * 0.05, 1.5);
      break;
    }
    case 'paper': {
      ctx.fillStyle = `rgba(36,26,14,${(strong ? 0.9 : 0.55) * a})`; ctx.fillRect(0, 0, W, H);
      const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.2, W / 2, H / 2, Math.max(W, H) * 0.75);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${0.55 * a})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); break;
    }
    case 'felt': feltDesk(ctx, W, H, (strong ? 0.96 : 0.7) * a); break;
    case 'scrim': default: {
      const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, `rgba(0,0,0,${0.25 * a})`); g.addColorStop(1, `rgba(0,0,0,${(strong ? 0.7 : 0.5) * a})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
  }
  if (P.motif === 'grid' || P.motif === 'scan') {
    const gs = Math.min(W, H) * 0.06;
    ctx.strokeStyle = hexA(P.accent, 0.12 * a); ctx.lineWidth = 1; ctx.beginPath();
    for (let x = (W / 2) % gs; x < W; x += gs) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    for (let y = (H / 2) % gs; y < H; y += gs) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.stroke();
  }
}

function hexA(hex: string, a: number) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/**
 * Draw lines of text with the pack's entrance animation. `t` = seconds since
 * this text block starts; `hi` = words drawn in the accent colour.
 * Returns the widest line's width.
 */
function packText(ctx: Ctx, P: DocPack, lines: string[], x: number, y: number, px: number, t: number, opts: { align?: CanvasTextAlign; color?: string; hi?: Set<string>; small?: boolean; lh?: number } = {}): number {
  const align = opts.align || 'center';
  const lh = px * (opts.lh || 1.12);
  const color = opts.color || P.ink;
  const spacing = setFont(ctx, P, px, opts.small);
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  const L = lines.map((l) => (P.upper && !opts.small ? l.toUpperCase() : l));
  let maxW = 0;
  const totalChars = L.reduce((n, l) => n + l.length, 0) || 1;
  let charsBefore = 0, wordsBefore = 0;
  L.forEach((line, li) => {
    const ly = y + (li - (L.length - 1) / 2) * lh;
    const words = line.split(/(\s+)/);
    const lw = ctx.measureText(line).width;
    maxW = Math.max(maxW, lw);
    let cx = align === 'center' ? x - lw / 2 : align === 'right' ? x - lw : x;
    const x0 = cx;
    const lineT = t - li * 0.12;
    ctx.save();
    // line-level entrances
    if (P.enter === 'mask') {
      ctx.beginPath(); ctx.rect(x0 - px, ly - lh * 0.62, lw + px * 2, lh * 1.24); ctx.clip();
      ctx.translate(0, (1 - expo(lineT / 0.45)) * lh);
    } else if (P.enter === 'scan') {
      const k = clamp01(lineT / 0.5);
      ctx.beginPath(); ctx.rect(x0 - px, ly - lh * 0.6, (lw + px * 2) * k, lh * 1.2); ctx.clip();
    } else if (P.enter === 'block') {
      const k = clamp01(lineT / 0.55);
      if (k < 1) {
        // colour block sweeps in then out, leaving the text
        const a = Math.min(1, k * 2), b = Math.max(0, k * 2 - 1);
        ctx.save(); ctx.fillStyle = P.accent;
        ctx.fillRect(x0 - px * 0.15 + (lw + px * 0.3) * eo(b), ly - lh * 0.5, (lw + px * 0.3) * (eo(a) - eo(b)), lh);
        ctx.restore();
        ctx.beginPath(); ctx.rect(x0 - px * 0.2, ly - lh * 0.6, (lw + px * 0.4) * eo(b), lh * 1.2); ctx.clip();
      }
    }
    let lineAlpha = 1, sc = 1, blur = 0, jx = 0;
    if (P.enter === 'snap') { lineAlpha = expo(lineT / 0.3); sc = 0.95 + 0.05 * expo(lineT / 0.3); }
    else if (P.enter === 'blur') { lineAlpha = eo(lineT / 0.9); blur = (1 - eo(lineT / 0.9)) * px * 0.25; }
    else if (P.enter === 'burn') { lineAlpha = eo(lineT / 0.8); }
    else if (P.enter === 'glitch') { lineAlpha = lineT < 0 ? 0 : lineT < 0.08 ? 0.5 : 1; jx = lineT < 0.35 ? (hash(Math.floor(lineT * 40) + li) - 0.5) * px * 0.3 : 0; }
    if (lineT < 0 && P.enter !== 'word' && P.enter !== 'letter' && P.enter !== 'type') lineAlpha = 0;
    if (sc !== 1) { ctx.translate(x, ly); ctx.scale(sc, sc); ctx.translate(-x, -ly); }
    let bl: BlurLayer | null = null;
    if (blur > 0.3) {
      const pad = blur * 3 + px * 0.3, half = Math.max(lh * 0.5, px * 0.8);
      bl = blurBegin(ctx, x0 - pad, ly - half - pad, lw + pad * 2, half * 2 + pad * 2, spacing);
      if (!bl) (ctx as any).filter = `blur(${blur.toFixed(1)}px)`;
    }
    const dc = bl ? bl.g : ctx;
    for (const tok of words) {
      const tw = ctx.measureText(tok).width;
      if (/^\s+$/.test(tok)) { cx += tw; charsBefore += tok.length; continue; }
      const clean = tok.replace(/[^\p{L}\p{N}%$]/gu, '').toUpperCase();
      const fill = opts.hi && opts.hi.has(clean) ? P.accent : color;
      let a = lineAlpha, dy = 0, wsc = 1, visible = tok;
      if (P.enter === 'word') { const wt = t - wordsBefore * 0.09; a = eo(wt / 0.25); dy = (1 - back(wt / 0.35)) * px * 0.35; wsc = 0.9 + 0.1 * back(wt / 0.35); }
      else if (P.enter === 'letter' || P.enter === 'type') {
        const per = P.enter === 'type' ? 0.045 : 0.035;
        const shown = Math.max(0, Math.min(tok.length, Math.floor((t - 0.05) / per) - charsBefore));
        visible = tok.slice(0, shown);
        if (P.enter === 'letter') { a = shown > 0 ? 1 : 0; }
      }
      if (visible) {
        dc.save();
        dc.globalAlpha *= Math.max(0, Math.min(1, a));
        if (wsc !== 1) { dc.translate(cx + tw / 2, ly + dy); dc.scale(wsc, wsc); dc.translate(-(cx + tw / 2), -ly); } else if (dy) dc.translate(0, dy);
        dc.shadowColor = 'rgba(0,0,0,0.55)'; dc.shadowBlur = px * 0.18; dc.shadowOffsetY = px * 0.04;
        if (P.enter === 'glitch' && jx) {
          dc.globalCompositeOperation = 'lighter';
          dc.fillStyle = hexA(P.accent, 0.7); dc.fillText(visible, cx + jx, ly);
          dc.fillStyle = hexA(P.accent2, 0.7); dc.fillText(visible, cx - jx, ly);
          dc.globalCompositeOperation = 'source-over';
        }
        if (P.enter === 'burn' && lineT < 0.6) { dc.shadowColor = hexA('#fff2cc', 0.9); dc.shadowBlur = px * (0.9 - lineT); }
        dc.fillStyle = fill; dc.fillText(visible, cx + jx, ly);
        if (P.motif === 'marker' && opts.hi && opts.hi.has(clean) && visible.length === tok.length) {
          dc.shadowColor = 'transparent'; dc.strokeStyle = P.accent; dc.lineWidth = Math.max(2, px * 0.07); dc.lineCap = 'round';
          dc.beginPath(); dc.moveTo(cx, ly + px * 0.55); dc.lineTo(cx + tw, ly + px * 0.5); dc.stroke();
        }
        dc.restore();
      }
      cx += tw; charsBefore += tok.length; wordsBefore++;
    }
    if (bl) blurEnd(ctx, bl, blur);
    (ctx as any).filter = 'none';
    // typewriter cursor
    if (P.enter === 'type' && t >= 0) {
      const cpos = Math.floor((t - 0.05) / 0.045);
      const start = charsBefore - line.length;
      const typing = cpos >= start && cpos < charsBefore;
      const done = cpos >= totalChars;
      if (typing || (done && li === L.length - 1 && Math.floor(t * 2.5) % 2 === 0)) {
        const shownW = ctx.measureText(line.slice(0, Math.max(0, Math.min(line.length, cpos - start)))).width;
        ctx.fillStyle = P.accent; ctx.fillRect(x0 + shownW + px * 0.05, ly - px * 0.45, px * 0.5, px * 0.9);
      }
    }
    if (P.enter === 'scan') {
      const k = clamp01(lineT / 0.5);
      if (k > 0 && k < 1) { ctx.restore(); ctx.save(); ctx.fillStyle = P.accent; ctx.shadowColor = P.accent; ctx.shadowBlur = px * 0.4; ctx.fillRect(x0 - px + (lw + px * 2) * k, ly - lh * 0.6, Math.max(2, px * 0.06), lh * 1.2); }
    }
    ctx.restore();
  });
  unset(ctx);
  // film-burn flash over the whole block
  if (P.enter === 'burn' && t < 0.5 && t >= 0) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const R = Math.max(maxW * 0.75, lh * 2);
    const g = ctx.createRadialGradient(x, y, 0, x, y, R);
    g.addColorStop(0, hexA('#ffcf8a', 0.4 * (1 - t / 0.5))); g.addColorStop(1, hexA('#ffcf8a', 0));
    ctx.fillStyle = g; ctx.fillRect(x - R, y - R, R * 2, R * 2); ctx.restore();
  }
  return maxW;
}

/** The pack's decoration around a text block (centre cx,cy; size w,h). */
function motif(ctx: Ctx, P: DocPack, cx: number, cy: number, w: number, h: number, k: number, s: number, t = 1) {
  const lw = Math.max(1.5, s * 0.004);
  ctx.save();
  ctx.strokeStyle = P.accent; ctx.fillStyle = P.accent; ctx.lineWidth = lw;
  const e = eo(k);
  switch (P.motif) {
    case 'bar': ctx.fillRect(cx - w / 2 - s * 0.03, cy - h / 2, s * 0.012, h * e); break;
    case 'underline': ctx.fillRect(cx - (w * 0.5) * e, cy + h / 2 + s * 0.02, w * e, Math.max(1.5, s * 0.003)); break;
    case 'brackets': {
      const m = s * 0.035, L = s * 0.05 * e;
      const x0 = cx - w / 2 - m, x1 = cx + w / 2 + m, y0 = cy - h / 2 - m, y1 = cy + h / 2 + m;
      for (const [x, y, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]] as const) {
        ctx.beginPath(); ctx.moveTo(x, y + sy * L); ctx.lineTo(x, y); ctx.lineTo(x + sx * L, y); ctx.stroke();
      }
      break;
    }
    case 'box': { const m = s * 0.03; ctx.globalAlpha *= e; ctx.strokeRect(cx - w / 2 - m, cy - h / 2 - m, w + m * 2, h + m * 2); break; }
    case 'frame': {
      // thin double rule above and below, like an old title card
      const m = s * 0.04;
      for (const yy of [cy - h / 2 - m, cy + h / 2 + m]) { ctx.fillRect(cx - (w / 2) * e, yy, w * e, lw); ctx.fillRect(cx - (w / 2) * e * 0.8, yy + (yy < cy ? -lw * 3 : lw * 3), w * 0.8 * e, lw * 0.6); }
      break;
    }
    case 'chalk': {
      // hand-drawn underline with a slight wobble
      ctx.strokeStyle = P.accent; ctx.lineWidth = lw * 1.6; ctx.lineCap = 'round';
      ctx.beginPath();
      const n = 24, y0 = cy + h / 2 + s * 0.03;
      for (let i = 0; i <= n * e; i++) { const u = i / n; const px = cx - w / 2 + u * w; const py = y0 + Math.sin(u * 9 + 1.3) * s * 0.004; if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
      ctx.stroke(); break;
    }
    case 'stamp': {
      if (t < 0.25) break;
      const st = back((t - 0.25) / 0.3);
      ctx.translate(cx + w / 2 + s * 0.02, cy - h / 2 - s * 0.03); ctx.rotate(-0.18); ctx.scale(1.6 - 0.6 * st, 1.6 - 0.6 * st);
      ctx.globalAlpha *= clamp01((t - 0.25) / 0.15) * 0.9; ctx.lineWidth = lw * 1.5;
      font(ctx, 800, s * 0.028, MONO); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const tw = ctx.measureText('CONFIDENTIAL').width;
      ctx.strokeRect(-tw / 2 - s * 0.012, -s * 0.022, tw + s * 0.024, s * 0.044); ctx.fillText('CONFIDENTIAL', 0, 0);
      break;
    }
    case 'marker': {
      // red editor's marker: a quick, slightly uneven underline swipe
      ctx.strokeStyle = P.accent; ctx.lineWidth = Math.max(3, s * 0.009); ctx.lineCap = 'round'; ctx.globalAlpha *= 0.92;
      const y0 = cy + h / 2 + s * 0.018, x0 = cx - w / 2 - s * 0.01, len = (w + s * 0.02) * e;
      ctx.beginPath(); ctx.moveTo(x0, y0 + s * 0.004);
      ctx.quadraticCurveTo(x0 + len * 0.5, y0 - s * 0.006, x0 + len, y0 + s * 0.002); ctx.stroke();
      break;
    }
    case 'grid': case 'scan': {
      const m = s * 0.03, L = s * 0.035 * e;
      const x0 = cx - w / 2 - m, x1 = cx + w / 2 + m, y0 = cy - h / 2 - m, y1 = cy + h / 2 + m;
      for (const [x, y, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]] as const) {
        ctx.beginPath(); ctx.moveTo(x, y + sy * L); ctx.lineTo(x, y); ctx.lineTo(x + sx * L, y); ctx.stroke();
      }
      font(ctx, 400, s * 0.016, MONO); ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.globalAlpha *= e * 0.8;
      ctx.fillText(`REC ${String(Math.floor(t * 24) % 100).padStart(2, '0')}`, x0, y0 - s * 0.008);
      break;
    }
  }
  ctx.restore();
}

function lines(ctx: Ctx, P: DocPack, text: string, px: number, maxW: number, max = 3): string[] {
  setFont(ctx, P, px);
  const out = wrap(ctx, P.upper ? text.toUpperCase() : text, maxW).slice(0, max);
  unset(ctx);
  return out;
}

const hiSet = (s: string) => new Set(s.toUpperCase().split(/[\s,]+/).map((w) => w.replace(/[^\p{L}\p{N}%$]/gu, '')).filter(Boolean));

function countUp(value: string, k: number): string {
  const n = parseFloat(value.replace(/,/g, ''));
  if (!isFinite(n)) return value;
  const dec = Math.min(3, (value.split('.')[1] || '').replace(/\D.*$/, '').length);
  return (n * k).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
}

/** Odometer: each digit rolls into place, left to right. */
function odometer(ctx: Ctx, text: string, x: number, y: number, px: number, t: number, color: string, align: CanvasTextAlign) {
  const w = ctx.measureText(text).width;
  let cx = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  ctx.textAlign = 'left';
  [...text].forEach((ch, i) => {
    const cw = ctx.measureText(ch).width;
    const k = eo((t - i * 0.07) / 0.6);
    ctx.save(); ctx.beginPath(); ctx.rect(cx - 2, y - px * 0.62, cw + 4, px * 1.24); ctx.clip();
    if (/\d/.test(ch) && k < 1) {
      const d = parseInt(ch, 10), roll = (d + 10) * k; // one full turn, then lands on the digit
      const base = Math.floor(roll), frac = roll - base;
      ctx.fillStyle = color;
      ctx.fillText(String(base % 10), cx, y + frac * px * 1.1);
      ctx.fillText(String((base + 1) % 10), cx, y - (1 - frac) * px * 1.1);
    } else { ctx.globalAlpha *= clamp01((t - i * 0.07) / 0.2); ctx.fillStyle = color; ctx.fillText(ch, cx, y); }
    ctx.restore();
    cx += cw;
  });
}

// ─── the 8 kinds ─────────────────────────────────────────────────
function drawKind(P: DocPack, kind: PackKind, a: D) {
  const { ctx, W, H, inP, outP, t, tx } = a;
  const s = Math.min(W, H);
  ctx.save(); ctx.globalAlpha = outP;
  switch (kind) {
    case 'intro': {
      background(ctx, P, W, H, inP * 1.4);
      const big = s * (P.weight >= 800 ? 0.1 : 0.095);
      const L = lines(ctx, P, tx.title, big, W * 0.84, 3);
      const w = packText(ctx, P, L, W / 2, H * 0.47, big, t - 0.15, { hi: hiSet(tx.highlight || '') });
      motif(ctx, P, W / 2, H * 0.47, w, L.length * big * 1.12, (t - 0.1) / 0.6, s, t);
      if (tx.sub) packText(ctx, P, [tx.sub], W / 2, H * 0.47 + (L.length * big * 1.12) / 2 + s * 0.075, s * 0.032, t - 0.7, { small: true, color: P.accent });
      break;
    }
    case 'chapter': {
      background(ctx, P, W, H, inP * 1.4);
      const big = s * 0.085;
      packText(ctx, P, [tx.num], W / 2, H * 0.4, s * 0.03, t - 0.05, { small: true, color: P.accent });
      const L = lines(ctx, P, tx.title, big, W * 0.8, 2);
      const w = packText(ctx, P, L, W / 2, H * 0.52, big, t - 0.25);
      motif(ctx, P, W / 2, H * 0.52, w, L.length * big * 1.12, (t - 0.2) / 0.6, s, t);
      break;
    }
    case 'label': {
      // lower third: name / place + small line
      const x = W * 0.07, y = H * 0.8;
      const g = ctx.createLinearGradient(0, H * 0.55, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${0.55 * inP})`);
      ctx.fillStyle = g; ctx.fillRect(0, H * 0.55, W, H * 0.45);
      const px = s * 0.055;
      setFont(ctx, P, px);
      const nm = P.upper ? tx.name.toUpperCase() : tx.name;
      const w = ctx.measureText(nm).width; unset(ctx);
      if (P.motif === 'bar' || P.motif === 'box') { ctx.fillStyle = hexA('#000000', 0.55 * eo(t / 0.4)); ctx.fillRect(x - s * 0.02, y - px * 0.8, (w + s * 0.04) * eo(t / 0.4), px * 1.6); }
      if (P.motif !== 'stamp') motif(ctx, P, x + w / 2, tx.sub ? y + px * 0.42 : y, w, tx.sub ? px * 1.95 : px * 1.1, t / 0.5, s, t);
      packText(ctx, P, [tx.name], x, y, px, t - 0.1, { align: 'left' });
      if (tx.sub) packText(ctx, P, [tx.sub], x, y + px * 0.95, s * 0.026, t - 0.45, { align: 'left', small: true, color: P.accent });
      break;
    }
    case 'stat': {
      const strong = P.bg === 'black' || P.bg === 'navy' || P.bg === 'charcoal';
      background(ctx, P, W, H, inP, false);
      const px = s * 0.17;
      setFont(ctx, P, px);
      ctx.textBaseline = 'middle';
      const val = `${tx.prefix || ''}${countUp(tx.value, 1)}${tx.suffix || ''}`;
      ctx.save(); ctx.globalAlpha *= eo(t / 0.2);
      if (P.n === 2 || P.n === 10) odometer(ctx, val, W / 2, H * 0.44, px, t, P.accent, 'center');
      else { ctx.textAlign = 'center'; ctx.fillStyle = P.accent; ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = px * 0.12; ctx.fillText(`${tx.prefix || ''}${countUp(tx.value, eo(t / 1.2))}${tx.suffix || ''}`, W / 2, H * 0.44); }
      ctx.restore();
      const w = ctx.measureText(val).width; unset(ctx);
      motif(ctx, P, W / 2, H * 0.44, w, px, (t - 0.2) / 0.6, s, t);
      const L = lines(ctx, P, tx.label, s * 0.04, W * 0.8, 2);
      const below = P.motif === 'none' || P.motif === 'bar' || P.motif === 'stamp' ? 0 : P.motif === 'frame' ? s * 0.07 : s * 0.05;
      packText(ctx, P, L, W / 2, H * 0.44 + px * 0.75 + below + (L.length - 1) * s * 0.022, s * 0.04, t - 0.45, { small: !strong && false });
      break;
    }
    case 'statement': {
      background(ctx, P, W, H, inP * 1.6);
      const words = tx.text.split(/\s+/).length;
      const big = s * (words > 6 ? 0.075 : 0.095);
      const L = lines(ctx, P, tx.text, big, W * 0.84, 3);
      const w = packText(ctx, P, L, W / 2, H * 0.5, big, t, { hi: hiSet(tx.highlight || '') });
      if (P.motif !== 'stamp') motif(ctx, P, W / 2, H * 0.5, w, L.length * big * 1.12, (t - 0.2) / 0.6, s, t);
      break;
    }
    case 'date': {
      const x = W * 0.08, y = H * 0.5;
      const g = ctx.createLinearGradient(W * 0.65, 0, 0, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${0.6 * inP})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const px = s * 0.14;
      const w = packText(ctx, P, [tx.date], x, y - s * 0.03, px, t, { align: 'left', color: P.accent });
      motif(ctx, P, x + w / 2, y - s * 0.03, w, px, t / 0.5, s, t);
      const L = lines(ctx, P, tx.caption, s * 0.034, W * 0.55, 2);
      packText(ctx, P, L, x, y + px * 0.62 + (L.length - 1) * s * 0.02, s * 0.034, t - 0.5, { align: 'left', small: true });
      break;
    }
    case 'quote': {
      background(ctx, P, W, H, inP * 1.3);
      const px = s * 0.055;
      font(ctx, P.weight2, px, P.family === MONO ? MONO : P.family2 === CHALK ? CHALK : SERIF, P.family !== MONO);
      const L = wrap(ctx, `“${tx.quote}”`, W * 0.74).slice(0, 4);
      const pk = { ...P, upper: false, family: P.family === MONO ? MONO : P.family2 === CHALK ? CHALK : SERIF, weight: 400, track: 0 } as DocPack;
      packText(ctx, pk, L, W / 2, H * 0.46, px, t, { lh: 1.3 });
      packText(ctx, P, [tx.who], W / 2, H * 0.46 + (L.length * px * 1.3) / 2 + s * 0.05, s * 0.028, t - 0.8, { small: true, color: P.accent });
      break;
    }
    case 'outro': {
      background(ctx, P, W, H, inP * 1.3);
      const big = s * 0.07;
      const w = packText(ctx, P, [tx.title], W / 2, H * 0.36, big, t);
      motif(ctx, P, W / 2, H * 0.36, w, big, (t - 0.2) / 0.6, s, t);
      // floating comment card (like the end screens of big documentary channels)
      const k = eo((t - 0.5) / 0.6);
      const cw = Math.min(W * 0.62, s * 1.1), ch = s * 0.16, cx = W / 2 - cw / 2, cy = H * 0.52 + (1 - k) * s * 0.06;
      ctx.save(); ctx.globalAlpha *= k;
      ctx.fillStyle = 'rgba(22,27,34,0.92)'; ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = s * 0.03;
      const r = s * 0.02;
      ctx.beginPath(); ctx.moveTo(cx + r, cy); ctx.arcTo(cx + cw, cy, cx + cw, cy + ch, r); ctx.arcTo(cx + cw, cy + ch, cx, cy + ch, r); ctx.arcTo(cx, cy + ch, cx, cy, r); ctx.arcTo(cx, cy, cx + cw, cy, r); ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = P.accent; ctx.beginPath(); ctx.arc(cx + s * 0.05, cy + ch * 0.38, s * 0.024, 0, Math.PI * 2); ctx.fill();
      font(ctx, 700, s * 0.024, SANS); ctx.fillStyle = '#9aa4b2'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(tx.user, cx + s * 0.09, cy + ch * 0.3);
      font(ctx, 400, s * 0.03, SANS); ctx.fillStyle = '#ffffff';
      ctx.fillText(wrap(ctx, tx.comment, cw - s * 0.12)[0] || '', cx + s * 0.09, cy + ch * 0.62);
      ctx.restore();
      packText(ctx, P, [tx.cta], W / 2, H * 0.52 + s * 0.24, s * 0.032, t - 1.0, { small: true, color: P.accent });
      break;
    }
  }
  ctx.restore();
}

const f = (key: string, label: string, def: string, multiline = false) => ({ key, label, def, multiline });

const KIND_META: Record<PackKind, { name: string; dur: number; full: boolean; fields: ReturnType<typeof f>[] }> = {
  intro: { name: 'Intro Title', dur: 3.5, full: true, fields: [f('title', 'Title', 'You will never come back'), f('highlight', 'Accent words', 'never'), f('sub', 'Line below', 'A documentary')] },
  chapter: { name: 'Chapter Card', dur: 3, full: true, fields: [f('num', 'Part', 'Chapter 2'), f('title', 'Title', 'Into the unknown')] },
  label: { name: 'Name / Place', dur: 4, full: false, fields: [f('name', 'Name / place', 'Congo Basin'), f('sub', 'Small line', 'Central Africa')] },
  stat: { name: 'Big Number', dur: 3.5, full: false, fields: [f('value', 'Number', '1500'), f('prefix', 'Before', ''), f('suffix', 'After', ' km'), f('label', 'Label', 'of unmapped forest')] },
  statement: { name: 'Statement', dur: 2.4, full: true, fields: [f('text', 'Text', 'Nobody has ever come back'), f('highlight', 'Accent words', 'come back')] },
  date: { name: 'Date', dur: 3.5, full: false, fields: [f('date', 'Date / year', '1952'), f('caption', 'Caption', 'The year everything changed')] },
  quote: { name: 'Quote', dur: 5, full: true, fields: [f('quote', 'Quote', 'We knew something was wrong the moment the radio went silent.', true), f('who', 'Who', '— Radio operator, 1952')] },
  outro: { name: 'Outro + Comment', dur: 5.5, full: true, fields: [f('title', 'Title', 'Thanks for watching'), f('user', 'Comment by', '@viewer'), f('comment', 'Comment', 'Do the deep ocean next!'), f('cta', 'Call to action', 'Subscribe for the next expedition')] },
};

export const PACK_TEMPLATES: TemplateDef[] = DOC_PACKS.flatMap((P) => PACK_KINDS.map((k): TemplateDef => ({
  id: packTemplateId(P, k), name: `${KIND_META[k].name}`, group: `Documentary ${P.n} · ${P.name}`,
  defaultDuration: KIND_META[k].dur, fields: KIND_META[k].fields, fullFrame: KIND_META[k].full,
  draw: (a: D) => drawKind(P, k, a),
})));
