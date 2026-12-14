// Documentary overlay templates, rendered on the canvas by the same code path
// for preview and export. Each template is a pure draw(time) function.
import { Easing, TemplateInstance } from '../types';
import { drawFiltered } from './filtercache';
import type { DrawSource } from './render';
import { TEMPLATES2 } from './templates2';
import { TEMPLATES3 } from './templates3';
import { TEMPLATES4 } from './templates4';
import { TEMPLATES5 } from './templates5';
import { PACK_TEMPLATES } from './docpacks';
import { TEMPLATES6 } from './templates6';
import { TemplateLook, TemplateStyleChoice, templateLook, animFrame } from './templatestyle';

type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface TemplateField { key: string; label: string; def: string; multiline?: boolean }

export interface TemplateDrawArgs {
  ctx: Ctx2D; W: number; H: number;
  /** 0→1 intro envelope (eased) */ inP: number;
  /** 1→0 outro envelope */ outP: number;
  /** 0→1 over the whole instance */ p: number;
  t: number; dur: number;
  tx: Record<string, string>;
  curr: DrawSource | null; next: DrawSource | null;
  /** images for the template's photo slots (user-picked, else the images under/after it) */
  photos?: (DrawSource | null)[];
}

export interface TemplateDef {
  id: string;
  name: string;
  group: string;
  defaultDuration: number;
  fields: TemplateField[];
  /** true when it covers the whole frame (preview tiles use a dim backdrop) */
  fullFrame?: boolean;
  /** number of image slots the user can fill (Template tab → Images) */
  photos?: number;
  draw: (a: TemplateDrawArgs) => void;
}

// Live bindings: a template LOOK swaps these just before a template draws
// (see drawTemplate), so every template follows the chosen look.
export let SANS = '"Segoe UI", Inter, Arial, sans-serif';
export let SERIF = 'Georgia, "Times New Roman", serif';
export let IMPACT = 'Impact, "Arial Black", sans-serif';
export let MONO = '"Courier New", monospace';
export let ACCENT = '#e0b341';
export let RED = '#d7263d';

function useLook(l: TemplateLook) {
  SANS = l.sans; SERIF = l.serif; IMPACT = l.impact; MONO = l.mono; ACCENT = l.accent; RED = l.red;
}

export const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const EASINGS: Record<Easing, (t: number) => number> = {
  linear: (t) => t,
  easeOut: (t) => 1 - Math.pow(1 - t, 3),
  easeInOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  back: (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
};

export function font(ctx: Ctx2D, weight: number | string, px: number, family: string, italic = false) {
  ctx.font = `${italic ? 'italic ' : ''}${weight} ${Math.round(px)}px ${family}`;
}

export function wrap(ctx: Ctx2D, text: string, maxW: number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const w of para.split(/\s+/).filter(Boolean)) {
      const test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && line) { out.push(line); line = w; } else line = test;
    }
    out.push(line);
  }
  return out;
}

export function textBlock(ctx: Ctx2D, text: string, x: number, y: number, maxW: number, lineH: number, align: CanvasTextAlign = 'left'): number {
  ctx.textAlign = align;
  const lines = wrap(ctx, text, maxW);
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lineH));
  return lines.length * lineH;
}

export function rr(ctx: Ctx2D, x: number, y: number, w: number, h: number, r: number) {
  const q = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + q, y); ctx.arcTo(x + w, y, x + w, y + h, q); ctx.arcTo(x + w, y + h, x, y + h, q);
  ctx.arcTo(x, y + h, x, y, q); ctx.arcTo(x, y, x + w, y, q); ctx.closePath();
}

function srcSize(s: DrawSource): [number, number] {
  const a: any = s;
  return [a.videoWidth || a.naturalWidth || a.width || 16, a.videoHeight || a.naturalHeight || a.height || 9];
}

/** Draw a source covering a rect (cropped), optional greyscale. */
export function cover(ctx: Ctx2D, s: DrawSource | null, x: number, y: number, w: number, h: number, zoom = 1, filter = 'none') {
  if (!s) { ctx.fillStyle = '#22252c'; ctx.fillRect(x, y, w, h); return; }
  const [sw, sh] = srcSize(s);
  const f = Math.max(w / sw, h / sh) * zoom;
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  try { drawFiltered(ctx, s as CanvasImageSource, filter, x + w / 2 - (sw * f) / 2, y + h / 2 - (sh * f) / 2, sw * f, sh * f); } catch { /* not ready */ }
  ctx.restore();
}

export function shadowText(ctx: Ctx2D, px: number) {
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = px * 0.25; ctx.shadowOffsetY = px * 0.06;
}

const T: TemplateDef[] = [
  // ─── Base 6 ───
  {
    id: 'title-card', name: 'Title Card', group: 'Base', defaultDuration: 4, fullFrame: true,
    fields: [{ key: 'title', label: 'Title', def: 'THE LOST EXPEDITION' }, { key: 'sub', label: 'Subtitle', def: 'A true story · 1924' }],
    draw: ({ ctx, W, H, inP, outP, tx }) => {
      const s = Math.min(W, H);
      ctx.save();
      ctx.globalAlpha = Math.min(1, inP * 1.4) * outP * 0.92;
      ctx.fillStyle = '#07080a'; ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = inP * outP;
      ctx.fillStyle = '#f3efe6'; font(ctx, 700, s * 0.1, SERIF); ctx.textBaseline = 'middle';
      const lift = (1 - inP) * s * 0.04;
      textBlock(ctx, tx.title, W / 2, H / 2 - s * 0.04 + lift, W * 0.86, s * 0.11, 'center');
      ctx.fillStyle = ACCENT; ctx.fillRect(W / 2 - (s * 0.18 * inP), H / 2 + s * 0.06, s * 0.36 * inP, Math.max(2, s * 0.004));
      ctx.fillStyle = '#b9b4a8'; font(ctx, 400, s * 0.038, SANS);
      ctx.fillText(tx.sub, W / 2, H / 2 + s * 0.13 + lift);
      ctx.restore();
    },
  },
  {
    id: 'label-overlay', name: 'Label Overlay', group: 'Base', defaultDuration: 4,
    fields: [{ key: 'label', label: 'Label', def: 'LONDON, ENGLAND' }, { key: 'sub', label: 'Detail', def: 'March 1888' }],
    draw: ({ ctx, W, H, inP, outP, tx }) => {
      const s = Math.min(W, H);
      ctx.save(); ctx.globalAlpha = outP;
      font(ctx, 800, s * 0.042, SANS);
      const w1 = ctx.measureText(tx.label).width;
      font(ctx, 500, s * 0.03, SANS);
      const w2 = ctx.measureText(tx.sub).width;
      const bw = Math.max(w1, w2) + s * 0.1, bh = s * 0.14;
      const x = W * 0.05 - (1 - inP) * (bw + W * 0.05), y = H * 0.07;
      ctx.fillStyle = 'rgba(10,12,16,0.82)'; rr(ctx, x, y, bw, bh, s * 0.012); ctx.fill();
      ctx.fillStyle = ACCENT; ctx.fillRect(x, y, s * 0.008, bh);
      ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; font(ctx, 800, s * 0.042, SANS); ctx.textAlign = 'left';
      ctx.fillText(tx.label, x + s * 0.04, y + bh * 0.36);
      ctx.fillStyle = '#c9c9c9'; font(ctx, 500, s * 0.03, SANS); ctx.fillText(tx.sub, x + s * 0.04, y + bh * 0.72);
      ctx.restore();
    },
  },
  {
    id: 'split-compare', name: 'Split Compare', group: 'Base', photos: 2, defaultDuration: 5, fullFrame: true,
    fields: [{ key: 'left', label: 'Left label', def: 'THEN' }, { key: 'right', label: 'Right label', def: 'NOW' }],
    draw: ({ ctx, W, H, inP, outP, tx, curr, next }) => {
      const s = Math.min(W, H);
      ctx.save(); ctx.globalAlpha = outP;
      const half = W / 2;
      cover(ctx, curr, 0, 0, half, H, 1.02 + 0.03 * inP);
      cover(ctx, next || curr, half, 0, half, H, 1.02 + 0.03 * inP);
      ctx.fillStyle = '#fff'; ctx.fillRect(half - s * 0.004, H / 2 - (H / 2) * inP, s * 0.008, H * inP);
      font(ctx, 900, s * 0.06, SANS); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; shadowText(ctx, s * 0.06);
      ctx.globalAlpha = outP * inP;
      ctx.fillText(tx.left, half / 2, H * 0.88); ctx.fillText(tx.right, half + half / 2, H * 0.88);
      ctx.restore();
    },
  },
  {
    id: 'lower-third', name: 'Lower-Third Quote', group: 'Base', defaultDuration: 6,
    fields: [{ key: 'quote', label: 'Quote', def: '“We knew something was wrong the moment we arrived.”', multiline: true }, { key: 'who', label: 'Speaker', def: '— Chief Inspector, 1974' }],
    draw: ({ ctx, W, H, inP, outP, tx }) => {
      const s = Math.min(W, H);
      ctx.save(); ctx.globalAlpha = outP;
      font(ctx, 500, s * 0.04, SERIF, true);
      const lines = wrap(ctx, tx.quote, W * 0.62);
      const bh = lines.length * s * 0.052 + s * 0.11;
      const bw = W * 0.7;
      const x = W * 0.05, y = H * 0.93 - bh;
      ctx.beginPath(); ctx.rect(x, y, bw * inP, bh); ctx.clip();
      ctx.fillStyle = 'rgba(8,9,12,0.84)'; ctx.fillRect(x, y, bw, bh);
      ctx.fillStyle = ACCENT; ctx.fillRect(x, y, s * 0.008, bh);
      ctx.fillStyle = '#f5f2ea'; ctx.textBaseline = 'top'; font(ctx, 500, s * 0.04, SERIF, true);
      lines.forEach((l, i) => { ctx.textAlign = 'left'; ctx.fillText(l, x + s * 0.04, y + s * 0.03 + i * s * 0.052); });
      ctx.fillStyle = ACCENT; font(ctx, 700, s * 0.03, SANS);
      ctx.fillText(tx.who, x + s * 0.04, y + bh - s * 0.055);
      ctx.restore();
    },
  },
  {
    id: 'timeline', name: 'Historical Timeline', group: 'Base', defaultDuration: 6,
    fields: [{ key: 'title', label: 'Title', def: 'THE ROAD TO WAR' }, { key: 'years', label: 'Years (comma separated)', def: '1914, 1917, 1939, 1945' }, { key: 'active', label: 'Highlight index (1-based)', def: '3' }],
    draw: ({ ctx, W, H, inP, outP, p, tx }) => {
      const s = Math.min(W, H);
      const years = tx.years.split(',').map((y) => y.trim()).filter(Boolean);
      const act = Math.max(1, Math.min(years.length, parseInt(tx.active) || years.length)) - 1;
      ctx.save(); ctx.globalAlpha = outP;
      const y0 = H * 0.8;
      ctx.fillStyle = 'rgba(6,7,9,0.78)'; ctx.fillRect(0, y0 - s * 0.14, W, s * 0.26);
      const x0 = W * 0.08, x1 = W * 0.92;
      ctx.strokeStyle = '#8a8578'; ctx.lineWidth = Math.max(2, s * 0.004);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(lerp(x0, x1, inP), y0); ctx.stroke();
      const n = Math.max(1, years.length - 1);
      const markerT = clamp01((p - 0.15) / 0.5);
      years.forEach((yr, i) => {
        const x = lerp(x0, x1, i / n);
        if (x > lerp(x0, x1, inP)) return;
        const on = i === act;
        ctx.fillStyle = on ? ACCENT : '#cfc9bb';
        ctx.beginPath(); ctx.arc(x, y0, s * (on ? 0.016 : 0.01), 0, Math.PI * 2); ctx.fill();
        font(ctx, on ? 800 : 600, s * (on ? 0.045 : 0.034), SANS); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(yr, x, y0 + s * 0.06);
      });
      const mx = lerp(x0, lerp(x0, x1, act / n), markerT);
      ctx.fillStyle = ACCENT; ctx.beginPath(); ctx.moveTo(mx, y0 - s * 0.03); ctx.lineTo(mx - s * 0.015, y0 - s * 0.055); ctx.lineTo(mx + s * 0.015, y0 - s * 0.055); ctx.fill();
      ctx.fillStyle = '#fff'; font(ctx, 800, s * 0.04, SANS); ctx.textAlign = 'left'; ctx.fillText(tx.title, x0, y0 - s * 0.09);
      ctx.restore();
    },
  },
  {
    id: 'newspaper', name: 'Newspaper Headline', group: 'Base', defaultDuration: 5, fullFrame: true,
    fields: [{ key: 'paper', label: 'Paper name', def: 'THE DAILY CHRONICLE' }, { key: 'headline', label: 'Headline', def: 'MYSTERY DEEPENS AS SEARCH ENDS' }, { key: 'date', label: 'Date line', def: 'Tuesday, October 14, 1952 · Price 5¢' }],
    draw: ({ ctx, W, H, inP, outP, t, tx, curr }) => {
      const s = Math.min(W, H);
      ctx.save();
      ctx.globalAlpha = outP;
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, 0, W, H);
      const pw = Math.min(W * 0.62, H * 0.95 * 0.78), ph = pw * 1.25;
      const sc = lerp(1.8, 1, inP) + t * 0.006;
      ctx.translate(W / 2, H / 2); ctx.rotate(lerp(0.5, -0.03, inP)); ctx.scale(sc * Math.min(1, (H * 0.9) / ph), sc * Math.min(1, (H * 0.9) / ph));
      ctx.translate(-pw / 2, -ph / 2);
      ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = s * 0.05;
      ctx.fillStyle = '#ece4d0'; ctx.fillRect(0, 0, pw, ph); ctx.shadowColor = 'transparent';
      ctx.fillStyle = '#1b1914'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      font(ctx, 900, pw * 0.075, SERIF); ctx.fillText(tx.paper, pw / 2, pw * 0.04);
      ctx.fillRect(pw * 0.05, pw * 0.14, pw * 0.9, 2); ctx.fillRect(pw * 0.05, pw * 0.185, pw * 0.9, 1);
      font(ctx, 400, pw * 0.024, SERIF); ctx.fillText(tx.date, pw / 2, pw * 0.152);
      font(ctx, 900, pw * 0.08, IMPACT);
      const hh = textBlock(ctx, tx.headline, pw / 2, pw * 0.21, pw * 0.88, pw * 0.085, 'center');
      const iy = pw * 0.23 + hh, ih = ph - iy - pw * 0.24;
      cover(ctx, curr, pw * 0.06, iy, pw * 0.88, ih, 1, 'grayscale(1) contrast(1.2) sepia(0.2)');
      ctx.fillStyle = '#5b574d';
      for (let c = 0; c < 3; c++) for (let l = 0; l < 6; l++) {
        ctx.fillRect(pw * (0.06 + c * 0.3), iy + ih + pw * 0.03 + l * pw * 0.028, pw * (0.26 - (l === 5 ? 0.1 : 0)), pw * 0.008);
      }
      ctx.restore();
    },
  },
  // ─── New 12 ───
  {
    id: 'cinematic-intro', name: 'Cinematic Intro', group: 'New', defaultDuration: 5,
    fields: [{ key: 'title', label: 'Title', def: 'S H A D O W S' }, { key: 'sub', label: 'Subtitle', def: 'AN AUTOCAPCUT ORIGINAL' }],
    draw: ({ ctx, W, H, inP, outP, t, tx }) => {
      const s = Math.min(W, H);
      ctx.save();
      const bar = H * 0.12 * inP;
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, bar); ctx.fillRect(0, H - bar, W, bar);
      ctx.globalAlpha = outP * clamp01(inP * 1.2 - 0.2);
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; shadowText(ctx, s * 0.08);
      font(ctx, 300, s * (0.085 + t * 0.002), SANS); ctx.fillText(tx.title, W / 2, H / 2);
      ctx.globalAlpha = outP * clamp01(inP * 1.5 - 0.5);
      font(ctx, 600, s * 0.026, SANS); ctx.fillStyle = '#cfcfcf'; ctx.fillText(tx.sub, W / 2, H / 2 + s * 0.09);
      ctx.restore();
    },
  },
  {
    id: 'map-journey', name: 'Map Journey', group: 'New', defaultDuration: 6, fullFrame: true,
    fields: [{ key: 'from', label: 'From', def: 'LISBON' }, { key: 'to', label: 'To', def: 'NEW YORK' }, { key: 'title', label: 'Caption', def: 'The voyage · 37 days' }],
    draw: ({ ctx, W, H, inP, outP, p, tx }) => {
      const s = Math.min(W, H);
      ctx.save(); ctx.globalAlpha = outP;
      ctx.fillStyle = 'rgba(20,28,30,0.82)'; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(190,200,180,0.12)'; ctx.lineWidth = 1;
      for (let x = 0; x < W; x += s * 0.08) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
      for (let y = 0; y < H; y += s * 0.08) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      ctx.fillStyle = 'rgba(160,150,120,0.22)';
      [[0.2, 0.45, 0.16], [0.28, 0.6, 0.1], [0.78, 0.42, 0.18], [0.7, 0.7, 0.09]].forEach(([x, y, r]) => {
        ctx.beginPath(); ctx.ellipse(W * x, H * y, W * r, H * r * 1.1, 0.4, 0, Math.PI * 2); ctx.fill();
      });
      const A = [W * 0.76, H * 0.42], B = [W * 0.22, H * 0.5], C = [W * 0.5, H * 0.18];
      const prog = clamp01((p - 0.1) / 0.6);
      ctx.strokeStyle = RED; ctx.lineWidth = Math.max(3, s * 0.008); ctx.setLineDash([s * 0.02, s * 0.014]);
      ctx.beginPath();
      const steps = 60;
      for (let i = 0; i <= steps * prog; i++) {
        const u = i / steps;
        const x = (1 - u) * (1 - u) * A[0] + 2 * (1 - u) * u * C[0] + u * u * B[0];
        const y = (1 - u) * (1 - u) * A[1] + 2 * (1 - u) * u * C[1] + u * u * B[1];
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke(); ctx.setLineDash([]);
      const dot = (x: number, y: number, label: string, on: boolean) => {
        ctx.fillStyle = on ? RED : '#e9e4d6'; ctx.beginPath(); ctx.arc(x, y, s * 0.014, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#f2eee4'; font(ctx, 800, s * 0.036, SANS); ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
        ctx.fillText(label, x, y - s * 0.03);
      };
      ctx.globalAlpha = outP * inP;
      dot(A[0], A[1], tx.from, true);
      if (prog >= 1) dot(B[0], B[1], tx.to, true);
      ctx.fillStyle = '#d8d2c2'; font(ctx, 500, s * 0.034, SERIF, true); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(tx.title, W / 2, H * 0.88);
      ctx.restore();
    },
  },
  {
    id: 'document-zoom', name: 'Document Zoom', group: 'New', defaultDuration: 6, fullFrame: true,
    fields: [{ key: 'head', label: 'Header', def: 'CONFIDENTIAL MEMORANDUM' }, { key: 'body', label: 'Body', def: 'Subject was last seen leaving the premises at 11:40 PM. No further contact has been established.', multiline: true }, { key: 'stamp', label: 'Stamp', def: 'CLASSIFIED' }],
    draw: ({ ctx, W, H, inP, outP, p, tx }) => {
      const s = Math.min(W, H);
      ctx.save(); ctx.globalAlpha = outP;
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(0, 0, W, H);
      const dw = Math.min(W * 0.6, H * 0.7), dh = dw * 1.2;
      const sc = lerp(1.7, 1, inP) * Math.min(1, (H * 0.92) / dh);
      ctx.translate(W / 2, H / 2); ctx.scale(sc, sc); ctx.rotate(-0.015); ctx.translate(-dw / 2, -dh / 2);
      ctx.fillStyle = '#f1ead8'; ctx.fillRect(0, 0, dw, dh);
      ctx.fillStyle = '#26221b'; ctx.textBaseline = 'top';
      font(ctx, 700, dw * 0.045, MONO); ctx.textAlign = 'center'; ctx.fillText(tx.head, dw / 2, dw * 0.08);
      ctx.fillRect(dw * 0.08, dw * 0.15, dw * 0.84, 2);
      const chars = Math.floor(tx.body.length * clamp01((p - 0.15) / 0.55));
      font(ctx, 400, dw * 0.038, MONO);
      textBlock(ctx, tx.body.slice(0, chars), dw * 0.08, dw * 0.2, dw * 0.84, dw * 0.058, 'left');
      const sp = clamp01((p - 0.72) / 0.08);
      if (sp > 0) {
        ctx.save(); ctx.translate(dw * 0.62, dh * 0.8); ctx.rotate(-0.25); ctx.scale(lerp(2, 1, sp), lerp(2, 1, sp));
        ctx.globalAlpha = outP * sp * 0.85; ctx.strokeStyle = RED; ctx.fillStyle = RED; ctx.lineWidth = dw * 0.01;
        font(ctx, 900, dw * 0.08, IMPACT); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const sw = ctx.measureText(tx.stamp).width + dw * 0.06;
        ctx.strokeRect(-sw / 2, -dw * 0.06, sw, dw * 0.12); ctx.fillText(tx.stamp, 0, 0);
        ctx.restore();
      }
      ctx.restore();
    },
  },
  {
    id: 'chapter-card', name: 'Chapter Card', group: 'New', defaultDuration: 4, fullFrame: true,
    fields: [{ key: 'num', label: 'Chapter', def: 'CHAPTER 2' }, { key: 'title', label: 'Title', def: 'The Disappearance' }],
    draw: ({ ctx, W, H, inP, outP, tx }) => {
      const s = Math.min(W, H);
      ctx.save(); ctx.globalAlpha = outP;
      ctx.fillStyle = 'rgba(8,8,10,0.86)'; ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = ACCENT; font(ctx, 700, s * 0.034, SANS); ctx.globalAlpha = outP * inP;
      ctx.fillText(tx.num.split('').join(String.fromCharCode(8202)), W / 2, H / 2 - s * 0.09);
      ctx.fillStyle = '#fff'; ctx.fillRect(W / 2 - s * 0.2 * inP, H / 2 - s * 0.045, s * 0.4 * inP, Math.max(2, s * 0.003));
      ctx.fillStyle = '#f4f1ea'; font(ctx, 400, s * 0.085, SERIF, true);
      ctx.fillText(tx.title, W / 2, H / 2 + s * 0.05 + (1 - inP) * s * 0.03);
      ctx.restore();
    },
  },
  {
    id: 'photo-stack', name: 'Photo Stack Reveal', group: 'New', photos: 3, defaultDuration: 5, fullFrame: true,
    fields: [{ key: 'caption', label: 'Caption', def: 'Family archive, 1961' }],
    draw: ({ ctx, W, H, outP, t, dur, tx, curr, next }) => {
      const s = Math.min(W, H);
      ctx.save(); ctx.globalAlpha = outP;
      ctx.fillStyle = 'rgba(22,18,14,0.85)'; ctx.fillRect(0, 0, W, H);
      const pics = [next || curr, curr, next || curr];
      const rots = [-0.12, 0.08, -0.03];
      const offs = [[-0.18, 0.02], [0.16, -0.03], [0, 0]];
      pics.forEach((src, i) => {
        const pp = EASINGS.back(clamp01((t - i * 0.35) / 0.55));
        if (pp <= 0) return;
        const pw = s * 0.62, ph = pw * 0.82;
        ctx.save();
        ctx.translate(W / 2 + offs[i][0] * W, H / 2 + offs[i][1] * H - (1 - pp) * H * 0.7);
        ctx.rotate(rots[i] * pp);
        ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = s * 0.04;
        ctx.fillStyle = '#f4efe3'; ctx.fillRect(-pw / 2 - s * 0.02, -ph / 2 - s * 0.02, pw + s * 0.04, ph + s * 0.1);
        ctx.shadowColor = 'transparent';
        cover(ctx, src, -pw / 2, -ph / 2, pw, ph, 1, 'sepia(0.35) contrast(1.05)');
        if (i === 2) { ctx.fillStyle = '#3a342b'; font(ctx, 400, s * 0.032, SERIF, true); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(tx.caption, 0, ph / 2 + s * 0.045); }
        ctx.restore();
      });
      void dur;
      ctx.restore();
    },
  },
  {
    id: 'before-after', name: 'Before/After Slider', group: 'New', photos: 2, defaultDuration: 5, fullFrame: true,
    fields: [{ key: 'before', label: 'Before', def: 'BEFORE' }, { key: 'after', label: 'After', def: 'AFTER' }],
    draw: ({ ctx, W, H, outP, p, tx, curr, next }) => {
      const s = Math.min(W, H);
      ctx.save(); ctx.globalAlpha = outP;
      cover(ctx, next || curr, 0, 0, W, H);
      const split = W * lerp(0.85, 0.2, EASINGS.easeInOut(clamp01((p - 0.1) / 0.75)));
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, split, H); ctx.clip();
      cover(ctx, curr, 0, 0, W, H, 1, 'grayscale(1) sepia(0.3)'); ctx.restore();
      ctx.fillStyle = '#fff'; ctx.fillRect(split - s * 0.003, 0, s * 0.006, H);
      ctx.beginPath(); ctx.arc(split, H / 2, s * 0.035, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#111'; font(ctx, 900, s * 0.03, SANS); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('⇆', split, H / 2);
      ctx.fillStyle = '#fff'; font(ctx, 900, s * 0.045, SANS); shadowText(ctx, s * 0.045);
      ctx.textAlign = 'left'; ctx.fillText(tx.before, W * 0.04, H * 0.08);
      ctx.textAlign = 'right'; ctx.fillText(tx.after, W * 0.96, H * 0.08);
      ctx.restore();
    },
  },
  {
    id: 'fact-box', name: 'Fact Box', group: 'New', defaultDuration: 5,
    fields: [{ key: 'head', label: 'Header', def: 'DID YOU KNOW?' }, { key: 'fact', label: 'Fact', def: 'Only 3 of the 31 crew members were ever found.', multiline: true }],
    draw: ({ ctx, W, H, inP, outP, tx }) => {
      const s = Math.min(W, H);
      ctx.save(); ctx.globalAlpha = outP;
      const bw = Math.min(W * 0.42, s * 0.8);
      font(ctx, 600, s * 0.036, SANS);
      const lines = wrap(ctx, tx.fact, bw - s * 0.08);
      const bh = s * 0.12 + lines.length * s * 0.048;
      const x = W * 0.95 - bw, y = H * 0.12;
      const sc = EASINGS.back(inP);
      ctx.translate(x + bw / 2, y + bh / 2); ctx.scale(sc, sc); ctx.translate(-(x + bw / 2), -(y + bh / 2));
      ctx.fillStyle = 'rgba(12,14,18,0.9)'; rr(ctx, x, y, bw, bh, s * 0.016); ctx.fill();
      ctx.fillStyle = ACCENT; rr(ctx, x, y, bw, s * 0.075, s * 0.016); ctx.fill(); ctx.fillRect(x, y + s * 0.05, bw, s * 0.025);
      ctx.fillStyle = '#111'; font(ctx, 900, s * 0.034, SANS); ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(tx.head, x + s * 0.04, y + s * 0.038);
      ctx.fillStyle = '#f2f2f2'; font(ctx, 600, s * 0.036, SANS); ctx.textBaseline = 'top';
      lines.forEach((l, i) => ctx.fillText(l, x + s * 0.04, y + s * 0.1 + i * s * 0.048));
      ctx.restore();
    },
  },
  {
    id: 'red-circle', name: 'Red Circle Highlight', group: 'New', defaultDuration: 4,
    fields: [{ key: 'label', label: 'Label', def: 'LOOK HERE' }, { key: 'x', label: 'X position (0–1)', def: '0.62' }, { key: 'y', label: 'Y position (0–1)', def: '0.42' }],
    draw: ({ ctx, W, H, outP, p, tx }) => {
      const s = Math.min(W, H);
      const cx = W * (parseFloat(tx.x) || 0.6), cy = H * (parseFloat(tx.y) || 0.45);
      const prog = clamp01(p / 0.35);
      ctx.save(); ctx.globalAlpha = outP;
      ctx.strokeStyle = RED; ctx.lineWidth = Math.max(4, s * 0.012); ctx.lineCap = 'round';
      ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = s * 0.01;
      ctx.beginPath();
      const steps = 70;
      for (let i = 0; i <= steps * prog; i++) {
        const a = -Math.PI / 2 + (i / steps) * Math.PI * 2.15;
        const wob = 1 + 0.05 * Math.sin(i * 0.5);
        const x = cx + Math.cos(a) * s * 0.16 * wob * 1.25, y = cy + Math.sin(a) * s * 0.12 * wob;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      const ap = clamp01((p - 0.35) / 0.2);
      if (ap > 0) {
        const ax = cx - s * 0.42, ay = cy + s * 0.28;
        ctx.globalAlpha = outP * ap;
        ctx.beginPath(); ctx.moveTo(ax + s * 0.06, ay - s * 0.03); ctx.lineTo(lerp(ax + s * 0.06, cx - s * 0.2, ap), lerp(ay - s * 0.03, cy + s * 0.1, ap)); ctx.stroke();
        ctx.fillStyle = RED; font(ctx, 900, s * 0.045, SANS); ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        ctx.fillText(tx.label, ax + s * 0.04, ay);
      }
      ctx.restore();
    },
  },
  {
    id: 'ken-burns', name: 'Ken Burns', group: 'New', photos: 1, defaultDuration: 6, fullFrame: true,
    fields: [{ key: 'caption', label: 'Caption (optional)', def: '' }, { key: 'dir', label: 'Direction (in / out / left / right)', def: 'in' }],
    draw: ({ ctx, W, H, outP, p, tx, curr }) => {
      const s = Math.min(W, H);
      if (!curr) return;
      const e = EASINGS.easeInOut(p);
      const d = (tx.dir || 'in').toLowerCase();
      const zoom = d === 'out' ? lerp(1.22, 1.02, e) : lerp(1.02, 1.22, e);
      const pan = d === 'left' ? lerp(0.08, -0.08, e) : d === 'right' ? lerp(-0.08, 0.08, e) : 0;
      ctx.save(); ctx.globalAlpha = outP;
      ctx.translate(pan * W, 0);
      cover(ctx, curr, -W * 0.1, 0, W * 1.2, H, zoom);
      ctx.restore();
      if (tx.caption) {
        ctx.save(); ctx.globalAlpha = outP; ctx.fillStyle = '#fff'; font(ctx, 600, s * 0.04, SERIF, true);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; shadowText(ctx, s * 0.04); ctx.fillText(tx.caption, W / 2, H * 0.9); ctx.restore();
      }
    },
  },
  {
    id: 'reveal-card', name: 'Reveal Card', group: 'New', photos: 1, defaultDuration: 5,
    fields: [{ key: 'title', label: 'Title', def: 'THE SUSPECT' }, { key: 'body', label: 'Details', def: 'Age 34 · Former bank clerk · Last seen in Paris', multiline: true }],
    draw: ({ ctx, W, H, inP, outP, tx }) => {
      const s = Math.min(W, H);
      ctx.save(); ctx.globalAlpha = outP;
      const bw = Math.min(W * 0.5, s * 0.9), bh = s * 0.3;
      const x = W * 0.06, y = H / 2 - bh / 2;
      ctx.beginPath(); ctx.rect(x, y, bw * inP, bh); ctx.clip();
      ctx.fillStyle = 'rgba(244,240,230,0.96)'; ctx.fillRect(x, y, bw, bh);
      ctx.fillStyle = RED; ctx.fillRect(x, y, bw, s * 0.012);
      ctx.fillStyle = '#121212'; font(ctx, 900, s * 0.065, IMPACT); ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.fillText(tx.title, x + s * 0.04, y + s * 0.04);
      ctx.fillStyle = '#383838'; font(ctx, 500, s * 0.034, SANS);
      textBlock(ctx, tx.body, x + s * 0.04, y + s * 0.13, bw - s * 0.08, s * 0.045);
      ctx.restore();
      ctx.save(); ctx.globalAlpha = outP * (1 - inP);
      ctx.fillStyle = RED; ctx.fillRect(x + bw * inP - s * 0.01, y, s * 0.02, bh); ctx.restore();
    },
  },
  {
    id: 'vs-card', name: 'VS Comparison Card', group: 'New', photos: 2, defaultDuration: 5, fullFrame: true,
    fields: [{ key: 'left', label: 'Left name', def: 'ROME' }, { key: 'right', label: 'Right name', def: 'CARTHAGE' }],
    draw: ({ ctx, W, H, inP, outP, tx, curr, next }) => {
      const s = Math.min(W, H);
      ctx.save(); ctx.globalAlpha = outP;
      ctx.fillStyle = '#0c0d10'; ctx.fillRect(0, 0, W, H);
      const pw = W * 0.4, ph = H * 0.66, py = H * 0.12;
      const slide = (1 - EASINGS.easeOut(inP)) * W * 0.5;
      ctx.save(); rr(ctx, W * 0.06 - slide, py, pw, ph, s * 0.02); ctx.clip(); cover(ctx, curr, W * 0.06 - slide, py, pw, ph); ctx.restore();
      ctx.save(); rr(ctx, W * 0.54 + slide, py, pw, ph, s * 0.02); ctx.clip(); cover(ctx, next || curr, W * 0.54 + slide, py, pw, ph); ctx.restore();
      ctx.fillStyle = '#fff'; font(ctx, 900, s * 0.055, SANS); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(tx.left, W * 0.06 + pw / 2 - slide, py + ph + s * 0.06);
      ctx.fillText(tx.right, W * 0.54 + pw / 2 + slide, py + ph + s * 0.06);
      const vs = EASINGS.back(clamp01((inP - 0.5) * 2));
      ctx.translate(W / 2, py + ph / 2); ctx.scale(vs, vs);
      ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(0, 0, s * 0.075, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; font(ctx, 900, s * 0.06, IMPACT); ctx.fillText('VS', 0, s * 0.004);
      ctx.restore();
    },
  },
  {
    id: 'outro-card', name: 'Outro Card', group: 'New', defaultDuration: 6, fullFrame: true,
    fields: [{ key: 'title', label: 'Title', def: 'Thanks for watching' }, { key: 'cta', label: 'Button', def: 'SUBSCRIBE FOR MORE' }, { key: 'next', label: 'Next video', def: 'Next: The Vanishing of Flight 19' }],
    draw: ({ ctx, W, H, inP, outP, t, tx }) => {
      const s = Math.min(W, H);
      ctx.save(); ctx.globalAlpha = Math.min(1, inP * 1.3) * outP;
      ctx.fillStyle = 'rgba(8,9,11,0.92)'; ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = inP * outP;
      ctx.fillStyle = '#fff'; font(ctx, 400, s * 0.075, SERIF, true); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(tx.title, W / 2, H * 0.3);
      font(ctx, 800, s * 0.036, SANS);
      const bw = ctx.measureText(tx.cta).width + s * 0.1, bh = s * 0.09;
      const pulse = 1 + 0.03 * Math.sin(t * 5);
      ctx.save(); ctx.translate(W / 2, H * 0.47); ctx.scale(pulse, pulse);
      ctx.fillStyle = RED; rr(ctx, -bw / 2, -bh / 2, bw, bh, bh / 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillText(tx.cta, 0, 0); ctx.restore();
      const cw = Math.min(W * 0.4, s * 0.6), ch = cw * 0.5625;
      ctx.strokeStyle = '#6b6f78'; ctx.lineWidth = 2; ctx.setLineDash([8, 6]);
      ctx.strokeRect(W / 2 - cw / 2, H * 0.58, cw, ch); ctx.setLineDash([]);
      ctx.fillStyle = '#c8c8c8'; font(ctx, 500, s * 0.03, SANS); ctx.fillText(tx.next, W / 2, H * 0.58 + ch / 2);
      ctx.restore();
    },
  },
  // ─── Motion pack (v2.2) ───
  {
    id: 'subscribe', name: 'Subscribe Reminder', group: 'Motion', defaultDuration: 4,
    fields: [{ key: 'text', label: 'Button', def: 'SUBSCRIBE' }, { key: 'done', label: 'After click', def: 'SUBSCRIBED' }],
    draw: ({ ctx, W, H, inP, outP, t, tx }) => {
      const s = Math.min(W, H);
      const clicked = t > 1.6;
      font(ctx, 800, s * 0.04, SANS);
      const label = clicked ? tx.done : tx.text;
      const bw = ctx.measureText(label).width + s * 0.12, bh = s * 0.09;
      const x = W / 2 - bw / 2, y = H * 0.8 + (1 - EASINGS.back(inP)) * H * 0.25;
      ctx.save(); ctx.globalAlpha = outP;
      const press = t > 1.5 && t < 1.7 ? 0.94 : 1;
      ctx.translate(W / 2, y + bh / 2); ctx.scale(press, press); ctx.translate(-W / 2, -(y + bh / 2));
      ctx.fillStyle = clicked ? '#3a3d45' : RED; rr(ctx, x, y, bw, bh, bh / 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, W / 2, y + bh / 2);
      // bell
      const bx = x + bw + s * 0.06, by = y + bh / 2, bp = clicked ? EASINGS.back(clamp01((t - 1.8) / 0.4)) : 0;
      if (bp > 0) {
        ctx.save(); ctx.translate(bx, by); ctx.rotate(Math.sin(t * 25) * 0.25 * (1 - clamp01((t - 1.8) / 1))); ctx.scale(bp, bp);
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, -s * 0.005, s * 0.022, Math.PI, 0); ctx.lineTo(s * 0.028, s * 0.02); ctx.lineTo(-s * 0.028, s * 0.02); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.arc(0, s * 0.027, s * 0.007, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      }
      // cursor
      const cp = EASINGS.easeInOut(clamp01((t - 0.5) / 0.9));
      const cx = lerp(W * 0.85, W / 2 + bw * 0.2, cp), cy = lerp(H * 1.05, y + bh * 0.65, cp);
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = Math.max(1, s * 0.003);
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, cy + s * 0.05); ctx.lineTo(cx + s * 0.013, cy + s * 0.038); ctx.lineTo(cx + s * 0.03, cy + s * 0.036); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    },
  },
  {
    id: 'kinetic-text', name: 'Kinetic Text', group: 'Motion', defaultDuration: 4, fullFrame: true,
    fields: [{ key: 'text', label: 'Words', def: 'NOBODY KNEW WHAT HAPPENED NEXT', multiline: true }],
    draw: ({ ctx, W, H, outP, t, tx }) => {
      const s = Math.min(W, H);
      const words = tx.text.split(/\s+/).filter(Boolean);
      ctx.save(); ctx.globalAlpha = outP;
      ctx.fillStyle = 'rgba(5,5,7,0.82)'; ctx.fillRect(0, 0, W, H);
      font(ctx, 900, s * 0.11, IMPACT); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const lines: string[][] = [[]]; let lw = 0;
      for (const w of words) { const ww = ctx.measureText(w + ' ').width; if (lw + ww > W * 0.85 && lines[lines.length - 1].length) { lines.push([]); lw = 0; } lines[lines.length - 1].push(w); lw += ww; }
      let k = 0;
      lines.forEach((ln, li) => {
        const y = H / 2 + (li - (lines.length - 1) / 2) * s * 0.13;
        const total = ctx.measureText(ln.join(' ')).width;
        let x = W / 2 - total / 2;
        for (const w of ln) {
          const ww = ctx.measureText(w).width;
          const p = clamp01((t - k * 0.22) / 0.25);
          if (p > 0) {
            ctx.save(); ctx.translate(x + ww / 2, y); const sc = lerp(2.2, 1, EASINGS.easeOut(p)); ctx.scale(sc, sc);
            ctx.globalAlpha = outP * p; ctx.fillStyle = k % 3 === 2 ? ACCENT : '#fff'; ctx.fillText(w, 0, 0); ctx.restore();
          }
          x += ww + ctx.measureText(' ').width; k++;
        }
      });
      ctx.restore();
    },
  },
  {
    id: 'quote-card', name: 'Quote Card', group: 'Motion', defaultDuration: 6, fullFrame: true,
    fields: [{ key: 'quote', label: 'Quote', def: 'History is written by those who survived it.', multiline: true }, { key: 'who', label: 'Author', def: '— Unknown soldier, 1945' }],
    draw: ({ ctx, W, H, inP, outP, t, tx }) => {
      const s = Math.min(W, H);
      ctx.save(); ctx.globalAlpha = outP;
      ctx.fillStyle = 'rgba(14,12,10,0.9)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = ACCENT; ctx.globalAlpha = outP * inP * 0.9; font(ctx, 700, s * 0.3, SERIF); ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.fillText('“', W * 0.1, H * 0.12);
      font(ctx, 400, s * 0.06, SERIF, true); ctx.fillStyle = '#f3efe6';
      const lines = wrap(ctx, tx.quote, W * 0.72);
      lines.forEach((l, i) => { ctx.globalAlpha = outP * clamp01((t - 0.3 - i * 0.35) / 0.5); ctx.textAlign = 'center'; ctx.fillText(l, W / 2, H / 2 - (lines.length * s * 0.075) / 2 + i * s * 0.075); });
      ctx.globalAlpha = outP * clamp01((t - 0.5 - lines.length * 0.35) / 0.5); ctx.fillStyle = ACCENT; font(ctx, 600, s * 0.032, SANS);
      ctx.fillText(tx.who, W / 2, H / 2 + (lines.length * s * 0.075) / 2 + s * 0.05);
      ctx.restore();
    },
  },
  {
    id: 'countdown', name: 'Countdown Number', group: 'Motion', defaultDuration: 3.5, fullFrame: true,
    fields: [{ key: 'number', label: 'Number', def: '#5' }, { key: 'title', label: 'Title', def: 'The Vanishing Village' }],
    draw: ({ ctx, W, H, inP, outP, t, tx }) => {
      const s = Math.min(W, H);
      ctx.save(); ctx.globalAlpha = outP;
      ctx.fillStyle = 'rgba(8,8,10,0.85)'; ctx.fillRect(0, 0, W, H);
      const cx = W / 2, cy = H * 0.44, rad = s * 0.2;
      ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.lineWidth = s * 0.012; ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = ACCENT; ctx.beginPath(); ctx.arc(cx, cy, rad, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * EASINGS.easeOut(clamp01(t / 1.2))); ctx.stroke();
      const sc = EASINGS.back(inP);
      ctx.save(); ctx.translate(cx, cy); ctx.scale(sc, sc);
      ctx.fillStyle = '#fff'; font(ctx, 900, s * 0.2, IMPACT); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(tx.number, 0, s * 0.01);
      ctx.restore();
      ctx.globalAlpha = outP * clamp01((t - 0.5) / 0.5); font(ctx, 600, s * 0.055, SERIF, true); ctx.fillStyle = '#f0ece2'; ctx.textAlign = 'center';
      ctx.fillText(tx.title, cx, H * 0.78);
      ctx.restore();
    },
  },
  {
    id: 'number-counter', name: 'Number Counter', group: 'Motion', defaultDuration: 4.5,
    fields: [{ key: 'value', label: 'Final number', def: '1000000' }, { key: 'prefix', label: 'Prefix', def: '$' }, { key: 'suffix', label: 'Suffix', def: '' }, { key: 'label', label: 'Label', def: 'stolen in a single night' }],
    draw: ({ ctx, W, H, inP, outP, t, tx }) => {
      const s = Math.min(W, H);
      const target = parseFloat((tx.value || '0').replace(/[^\d.]/g, '')) || 0;
      const v = target * EASINGS.easeOut(clamp01((t - 0.2) / 2));
      const shown = tx.prefix + (target >= 100 ? Math.round(v).toLocaleString('en-US') : v.toFixed(1)) + tx.suffix;
      ctx.save(); ctx.globalAlpha = outP;
      font(ctx, 900, s * 0.13, IMPACT);
      const w = Math.max(ctx.measureText(tx.prefix + target.toLocaleString('en-US') + tx.suffix).width, s * 0.4) + s * 0.12;
      const bx = W / 2 - w / 2, by = H * 0.32, bh = s * 0.3;
      ctx.translate(W / 2, by + bh / 2); const sc = EASINGS.back(inP); ctx.scale(sc, sc); ctx.translate(-W / 2, -(by + bh / 2));
      ctx.fillStyle = 'rgba(10,12,16,0.88)'; rr(ctx, bx, by, w, bh, s * 0.02); ctx.fill();
      ctx.fillStyle = ACCENT; ctx.fillRect(bx, by + bh - s * 0.008, w * clamp01((t - 0.2) / 2), s * 0.008);
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(shown, W / 2, by + bh * 0.42);
      font(ctx, 600, s * 0.036, SANS); ctx.fillStyle = '#c9c9c9'; ctx.fillText(tx.label, W / 2, by + bh * 0.8);
      ctx.restore();
    },
  },
  {
    id: 'map-pin', name: 'Map Pin Drop', group: 'Motion', defaultDuration: 4,
    fields: [{ key: 'label', label: 'Place', def: 'BERLIN' }, { key: 'sub', label: 'Detail', def: 'November 1989' }, { key: 'x', label: 'X (0–1)', def: '0.55' }, { key: 'y', label: 'Y (0–1)', def: '0.45' }],
    draw: ({ ctx, W, H, outP, t, tx }) => {
      const s = Math.min(W, H);
      const px = W * (parseFloat(tx.x) || 0.5), py = H * (parseFloat(tx.y) || 0.45);
      const drop = EASINGS.back(clamp01(t / 0.6));
      ctx.save(); ctx.globalAlpha = outP;
      for (let k = 0; k < 2; k++) {
        const rp = clamp01((t - 0.5 - k * 0.4) / 1.2);
        if (rp > 0 && rp < 1) { ctx.strokeStyle = `rgba(215,38,61,${1 - rp})`; ctx.lineWidth = s * 0.006; ctx.beginPath(); ctx.ellipse(px, py, s * 0.12 * rp, s * 0.04 * rp, 0, 0, Math.PI * 2); ctx.stroke(); }
      }
      const y = lerp(py - H * 0.5, py, drop);
      ctx.fillStyle = RED; ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = s * 0.02;
      ctx.beginPath(); ctx.arc(px, y - s * 0.07, s * 0.04, Math.PI * 0.85, Math.PI * 0.15); ctx.lineTo(px, y); ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(px, y - s * 0.072, s * 0.015, 0, Math.PI * 2); ctx.fill();
      const lp = clamp01((t - 0.7) / 0.4);
      if (lp > 0) {
        ctx.globalAlpha = outP * lp;
        font(ctx, 800, s * 0.045, SANS); const lw = Math.max(ctx.measureText(tx.label).width, s * 0.2) + s * 0.06;
        const lx = px + s * 0.06, ly = py - s * 0.14;
        ctx.fillStyle = 'rgba(10,12,16,0.88)'; rr(ctx, lx, ly, lw * lp, s * 0.12, s * 0.012); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(tx.label, lx + s * 0.03, ly + s * 0.04);
        ctx.fillStyle = '#bdbdbd'; font(ctx, 500, s * 0.03, SANS); ctx.fillText(tx.sub, lx + s * 0.03, ly + s * 0.085);
      }
      ctx.restore();
    },
  },
  {
    id: 'arrow-callout', name: 'Arrow Callout', group: 'Motion', defaultDuration: 4,
    fields: [{ key: 'label', label: 'Label', def: 'THE MISSING CLUE' }, { key: 'x', label: 'Point X (0–1)', def: '0.62' }, { key: 'y', label: 'Point Y (0–1)', def: '0.5' }],
    draw: ({ ctx, W, H, outP, t, tx }) => {
      const s = Math.min(W, H);
      const px = W * (parseFloat(tx.x) || 0.6), py = H * (parseFloat(tx.y) || 0.5);
      const lx = px > W / 2 ? W * 0.12 : W * 0.6, ly = H * 0.18;
      ctx.save(); ctx.globalAlpha = outP;
      font(ctx, 900, s * 0.045, SANS);
      const lw = ctx.measureText(tx.label).width + s * 0.06;
      const bp = EASINGS.back(clamp01(t / 0.4));
      ctx.fillStyle = '#ffd84d'; rr(ctx, lx, ly, lw * bp, s * 0.08, s * 0.01); ctx.fill();
      ctx.fillStyle = '#111'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; if (bp > 0.9) ctx.fillText(tx.label, lx + s * 0.03, ly + s * 0.04);
      const ap = EASINGS.easeInOut(clamp01((t - 0.35) / 0.6));
      const sx = lx + lw / 2, sy = ly + s * 0.09, cx = (sx + px) / 2 + (px > sx ? -1 : 1) * s * 0.08, cy = (sy + py) / 2 - s * 0.05;
      ctx.strokeStyle = '#ffd84d'; ctx.lineWidth = s * 0.008; ctx.lineCap = 'round';
      ctx.beginPath(); let ex = sx, ey = sy, qx = sx, qy = sy;
      for (let i = 0; i <= 40 * ap; i++) { const u = i / 40; qx = ex; qy = ey; ex = (1 - u) * (1 - u) * sx + 2 * (1 - u) * u * cx + u * u * px; ey = (1 - u) * (1 - u) * sy + 2 * (1 - u) * u * cy + u * u * py; if (i === 0) ctx.moveTo(ex, ey); else ctx.lineTo(ex, ey); }
      ctx.stroke();
      if (ap > 0.95) { const ang = Math.atan2(ey - qy, ex - qx); ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex - Math.cos(ang - 0.5) * s * 0.035, ey - Math.sin(ang - 0.5) * s * 0.035); ctx.moveTo(ex, ey); ctx.lineTo(ex - Math.cos(ang + 0.5) * s * 0.035, ey - Math.sin(ang + 0.5) * s * 0.035); ctx.stroke(); }
      ctx.restore();
    },
  },
  {
    id: 'spotlight', name: 'Zoom Spotlight', group: 'Motion', defaultDuration: 4,
    fields: [{ key: 'label', label: 'Label', def: 'Look closer…' }, { key: 'x', label: 'X (0–1)', def: '0.5' }, { key: 'y', label: 'Y (0–1)', def: '0.45' }],
    draw: ({ ctx, W, H, inP, outP, tx }) => {
      const s = Math.min(W, H);
      const px = W * (parseFloat(tx.x) || 0.5), py = H * (parseFloat(tx.y) || 0.45);
      const rad = lerp(Math.hypot(W, H), s * 0.2, EASINGS.easeInOut(inP));
      ctx.save(); ctx.globalAlpha = outP;
      ctx.fillStyle = 'rgba(0,0,0,0.78)';
      ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.arc(px, py, rad, 0, Math.PI * 2, true); ctx.fill('evenodd');
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = s * 0.004; ctx.beginPath(); ctx.arc(px, py, rad, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = outP * inP; ctx.fillStyle = '#fff'; font(ctx, 500, s * 0.045, SERIF, true); ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(tx.label, px, Math.min(H * 0.9, py + rad + s * 0.03));
      ctx.restore();
    },
  },
  {
    id: 'triptych', name: 'Split Screen ×3', group: 'Motion', photos: 3, defaultDuration: 5, fullFrame: true,
    fields: [{ key: 'title', label: 'Title (optional)', def: '' }],
    draw: ({ ctx, W, H, outP, t, tx, curr, next, photos }) => {
      const s = Math.min(W, H);
      ctx.save(); ctx.globalAlpha = outP;
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
      const srcs = [curr, next || curr, photos?.[2] ?? curr];
      const pw = W / 3;
      srcs.forEach((src, i) => {
        const p = EASINGS.easeOut(clamp01((t - i * 0.25) / 0.6));
        const y = lerp(i % 2 ? -H : H, 0, p);
        cover(ctx, src, i * pw + 2, y, pw - 4, H, 1.05 + 0.05 * i + 0.02 * t, i === 2 ? 'grayscale(1)' : 'none');
      });
      if (tx.title) { ctx.fillStyle = '#fff'; font(ctx, 900, s * 0.06, SANS); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; shadowText(ctx, s * 0.06); ctx.globalAlpha = outP * clamp01((t - 0.9) / 0.4); ctx.fillText(tx.title, W / 2, H * 0.88); }
      ctx.restore();
    },
  },
  {
    id: 'breaking-news', name: 'Breaking News Bar', group: 'Motion', defaultDuration: 6,
    fields: [{ key: 'tag', label: 'Tag', def: 'BREAKING NEWS' }, { key: 'headline', label: 'Headline', def: 'Search for missing crew enters third week' }, { key: 'ticker', label: 'Ticker', def: 'Coast guard expands search area · Families gather at harbour · More updates soon' }],
    draw: ({ ctx, W, H, inP, outP, t, tx }) => {
      const s = Math.min(W, H);
      ctx.save(); ctx.globalAlpha = outP;
      const y = H * 0.74, bh = s * 0.1, th = s * 0.05;
      const slide = (1 - EASINGS.easeOut(inP)) * W;
      ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.fillRect(-slide, y, W, bh);
      font(ctx, 900, s * 0.036, SANS); const tw = ctx.measureText(tx.tag).width + s * 0.06;
      ctx.fillStyle = '#c8102e'; ctx.fillRect(-slide, y - bh * 0.42, tw, bh * 0.42);
      ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(tx.tag, -slide + s * 0.03, y - bh * 0.21);
      ctx.fillStyle = '#111'; font(ctx, 800, s * 0.045, SANS); ctx.fillText(tx.headline, -slide + s * 0.03, y + bh / 2);
      ctx.fillStyle = '#1b1b1f'; ctx.fillRect(-slide, y + bh, W, th);
      ctx.save(); ctx.beginPath(); ctx.rect(0, y + bh, W, th); ctx.clip();
      font(ctx, 600, s * 0.03, SANS); ctx.fillStyle = '#f2f2f2';
      const tickW = ctx.measureText(tx.ticker + '     ').width;
      const off = W - ((t * s * 0.18) % (tickW + W));
      ctx.fillText(tx.ticker, off, y + bh + th / 2);
      ctx.restore();
      ctx.restore();
    },
  },
  {
    id: 'polaroid-pin', name: 'Pinned Polaroid', group: 'Motion', photos: 1, defaultDuration: 4.5,
    fields: [{ key: 'caption', label: 'Caption', def: 'Last known photo · 1987' }],
    draw: ({ ctx, W, H, outP, t, tx, curr }) => {
      const s = Math.min(W, H);
      ctx.save(); ctx.globalAlpha = outP;
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(0, 0, W, H);
      const p = EASINGS.back(clamp01(t / 0.7));
      const pw = s * 0.62, ph = pw * 0.8;
      ctx.translate(W / 2, H / 2 - (1 - p) * H * 0.6); ctx.rotate(lerp(-0.4, -0.05, p));
      ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = s * 0.04;
      ctx.fillStyle = '#f4efe3'; ctx.fillRect(-pw / 2 - s * 0.02, -ph / 2 - s * 0.02, pw + s * 0.04, ph + s * 0.11);
      ctx.shadowBlur = 0;
      cover(ctx, curr, -pw / 2, -ph / 2, pw, ph, 1, 'sepia(0.3) contrast(1.05)');
      ctx.fillStyle = 'rgba(235,225,180,0.75)'; ctx.save(); ctx.rotate(0.08); ctx.fillRect(-s * 0.08, -ph / 2 - s * 0.045, s * 0.16, s * 0.05); ctx.restore();
      ctx.fillStyle = '#2d2a24'; font(ctx, 400, s * 0.035, SERIF, true); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(tx.caption, 0, ph / 2 + s * 0.045);
      ctx.restore();
    },
  },
  {
    id: 'typewriter-title', name: 'Typewriter Title', group: 'Motion', defaultDuration: 4.5, fullFrame: true,
    fields: [{ key: 'title', label: 'Title', def: 'September 3rd, 1967' }, { key: 'sub', label: 'Subtitle', def: 'Somewhere outside Bristol' }],
    draw: ({ ctx, W, H, outP, t, tx }) => {
      const s = Math.min(W, H);
      ctx.save(); ctx.globalAlpha = outP;
      ctx.fillStyle = 'rgba(6,6,8,0.88)'; ctx.fillRect(0, 0, W, H);
      font(ctx, 700, s * 0.07, MONO); ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      const n = Math.min(tx.title.length, Math.floor(t / 0.08));
      const full = ctx.measureText(tx.title).width;
      const shown = tx.title.slice(0, n);
      const x0 = W / 2 - full / 2;
      ctx.fillStyle = '#f2eee4'; ctx.fillText(shown, x0, H * 0.46);
      if (Math.floor(t * 2.5) % 2 === 0 || n < tx.title.length) ctx.fillRect(x0 + ctx.measureText(shown).width + s * 0.008, H * 0.46 - s * 0.035, s * 0.03, s * 0.07);
      const sp = clamp01((t - tx.title.length * 0.08 - 0.2) / 0.5);
      ctx.globalAlpha = outP * sp; ctx.fillStyle = ACCENT; font(ctx, 400, s * 0.035, MONO); ctx.textAlign = 'center';
      ctx.fillText(tx.sub, W / 2, H * 0.58);
      ctx.restore();
    },
  },
  {
    id: 'glitch-title', name: 'Glitch Title', group: 'Motion', defaultDuration: 3.5, fullFrame: true,
    fields: [{ key: 'title', label: 'Title', def: 'SIGNAL LOST' }, { key: 'sub', label: 'Subtitle', def: 'Transmission ended 04:17 AM' }],
    draw: ({ ctx, W, H, inP, outP, t, tx }) => {
      const s = Math.min(W, H);
      ctx.save(); ctx.globalAlpha = outP;
      ctx.fillStyle = 'rgba(4,4,6,0.9)'; ctx.fillRect(0, 0, W, H);
      const glitch = t < 0.8 || (t % 1.7 < 0.12);
      const j = glitch ? (Math.sin(t * 97) * 0.5 + Math.sin(t * 61) * 0.5) * s * 0.015 : 0;
      font(ctx, 900, s * 0.13, IMPACT); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = outP * inP;
      ctx.fillStyle = 'rgba(255,0,70,0.9)'; ctx.fillText(tx.title, W / 2 - j - (glitch ? s * 0.006 : 0), H * 0.46);
      ctx.fillStyle = 'rgba(0,220,255,0.9)'; ctx.fillText(tx.title, W / 2 + j + (glitch ? s * 0.006 : 0), H * 0.46);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#fff'; ctx.fillText(tx.title, W / 2, H * 0.46);
      if (glitch) { ctx.fillStyle = 'rgba(255,255,255,0.15)'; for (let k = 0; k < 6; k++) ctx.fillRect(0, H * ((Math.sin(t * 40 + k * 7) + 1) / 2), W, s * 0.006); }
      ctx.globalAlpha = outP * clamp01((t - 0.9) / 0.4); ctx.fillStyle = '#9aa0ad'; font(ctx, 600, s * 0.033, MONO); ctx.fillText(tx.sub, W / 2, H * 0.6);
      ctx.restore();
    },
  },
  {
    id: 'highlight-text', name: 'Highlighted Quote', group: 'Motion', defaultDuration: 5, fullFrame: true,
    fields: [{ key: 'text', label: 'Sentence', def: 'The report said the ship sank, but the logbook told a different story.', multiline: true }, { key: 'mark', label: 'Words to highlight', def: 'a different story' }],
    draw: ({ ctx, W, H, inP, outP, t, tx }) => {
      const s = Math.min(W, H);
      ctx.save(); ctx.globalAlpha = outP;
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, 0, W, H);
      const cw = Math.min(W * 0.78, s * 1.4), sc = lerp(1.25, 1, EASINGS.easeOut(inP));
      ctx.translate(W / 2, H / 2); ctx.scale(sc, sc); ctx.rotate(-0.012);
      font(ctx, 500, s * 0.05, SERIF);
      const lines = wrap(ctx, tx.text, cw - s * 0.1);
      const ch = lines.length * s * 0.07 + s * 0.1;
      ctx.fillStyle = '#f3eee0'; ctx.fillRect(-cw / 2, -ch / 2, cw, ch);
      const hp = EASINGS.easeInOut(clamp01((t - 0.6) / 0.8));
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      lines.forEach((l, i) => {
        const y = -ch / 2 + s * 0.05 + s * 0.07 * (i + 0.5);
        const x0 = -cw / 2 + s * 0.05;
        const idx = tx.mark ? l.toLowerCase().indexOf(tx.mark.toLowerCase()) : -1;
        if (idx >= 0 && hp > 0) {
          const bx = x0 + ctx.measureText(l.slice(0, idx)).width, bw = ctx.measureText(l.slice(idx, idx + tx.mark.length)).width;
          ctx.fillStyle = 'rgba(255,216,77,0.85)'; ctx.fillRect(bx - s * 0.005, y - s * 0.03, (bw + s * 0.01) * hp, s * 0.06);
        }
        ctx.fillStyle = '#1d1a14'; ctx.fillText(l, x0, y);
      });
      ctx.restore();
    },
  },
];

T.push(...TEMPLATES2, ...TEMPLATES3, ...TEMPLATES4, ...TEMPLATES5, ...TEMPLATES6, ...PACK_TEMPLATES);
const BY_ID = new Map(T.map((d) => [d.id, d]));
export const TEMPLATES = T;
export const templateDef = (id: string) => BY_ID.get(id);

export function newTemplateInstance(templateId: string, start: number): TemplateInstance {
  const d = BY_ID.get(templateId)!;
  const texts: Record<string, string> = {};
  d.fields.forEach((f) => { texts[f.key] = f.def; });
  return { id: crypto.randomUUID(), templateId, start, duration: d.defaultDuration, texts, easing: 'easeOut', speed: 1 };
}

/** Draw one template instance at timeline time `time` (no-op when inactive). */
// ─── Look + animation wrapper ───────────────────────────────────

type AnyCanvas = OffscreenCanvas | HTMLCanvasElement;
function makeCanvas(w: number, h: number): AnyCanvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
}
let layer: AnyCanvas | null = null;
let halfLayer: ReturnType<typeof makeCanvas> | null = null;
/**
 * The template layer blurred at half size. A blur of 2 px or more hides the
 * half-size step completely, and it costs about a quarter of a full-size blur
 * (measured: 53 → 26 ms per 1080p frame in software drawing).
 */
function blurredHalf(W: number, H: number, filter: string): CanvasImageSource {
  const w = Math.ceil(W / 2), h = Math.ceil(H / 2);
  if (!halfLayer || halfLayer.width !== w || halfLayer.height !== h) halfLayer = makeCanvas(w, h);
  const c = halfLayer.getContext('2d') as Ctx2D;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  c.clearRect(0, 0, w, h);
  c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'medium';
  (c as any).filter = filter;
  c.drawImage(layer as CanvasImageSource, 0, 0, W, H, 0, 0, w, h);
  (c as any).filter = 'none';
  return halfLayer as CanvasImageSource;
}

function layerCtx(W: number, H: number): Ctx2D {
  if (!layer || layer.width !== W || layer.height !== H) layer = makeCanvas(W, H);
  const c = layer.getContext('2d') as Ctx2D;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; (c as any).filter = 'none';
  c.clearRect(0, 0, W, H);
  return c;
}

/** Where a template draws (fraction of the frame) — the pivot for zoom / pop / flip. Cached per template + aspect. */
const boxCache = new Map<string, [number, number, number, number]>();
function templateBox(d: TemplateDef, W: number, H: number): [number, number, number, number] {
  const key = `${d.id}|${(W / H).toFixed(3)}`;
  const hit = boxCache.get(key);
  if (hit) return hit;
  let box: [number, number, number, number] = [0, 0, 1, 1];
  if (!d.fullFrame) {
    try {
      const w = 160, h = Math.max(40, Math.round((160 * H) / W));
      const cv = makeCanvas(w, h);
      const c = (cv as any).getContext('2d', { willReadFrequently: true }) as Ctx2D;
      const tx: Record<string, string> = {};
      d.fields.forEach((f) => { tx[f.key] = f.def; });
      d.draw({ ctx: c, W: w, H: h, inP: 1, outP: 1, p: 0.5, t: d.defaultDuration * 0.5, dur: d.defaultDuration, tx, curr: null, next: null });
      const data = c.getImageData(0, 0, w, h).data;
      let x0 = w, y0 = h, x1 = -1, y1 = -1;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > 12) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 >= x0 && y1 >= y0) box = [x0 / w, y0 / h, (x1 + 1) / w, (y1 + 1) / h];
    } catch { /* keep full frame */ }
  }
  boxCache.set(key, box);
  return box;
}

export function drawTemplate(ctx: Ctx2D, inst: TemplateInstance, time: number, W: number, H: number, curr: DrawSource | null, next: DrawSource | null, photos?: (DrawSource | null)[], style?: TemplateStyleChoice): void {
  const d = BY_ID.get(inst.templateId);
  if (!d) return;
  const t = time - inst.start;
  if (t < 0 || t >= inst.duration) return;
  const spd = Math.max(0.25, Math.min(4, inst.speed || 1));
  const look = templateLook(inst.look || style?.look);
  const animId = inst.anim || style?.anim || 'builtin';
  const fr = animFrame(animId, t, inst.duration, spd);
  const ease = EASINGS[inst.easing] || EASINGS.easeOut;
  // A wrapper animation replaces the template's own intro/outro.
  const inP = fr ? 1 : ease(clamp01((t * spd) / 0.7));
  const outP = fr ? 1 : clamp01(((inst.duration - t) * spd) / 0.45);
  const tx: Record<string, string> = {};
  d.fields.forEach((f) => { tx[f.key] = inst.texts?.[f.key] ?? f.def; });
  const c0 = photos?.[0] ?? curr, c1 = photos?.[1] ?? next;
  const args = (c: Ctx2D): TemplateDrawArgs => ({ ctx: c, W, H, inP, outP, p: clamp01((t * spd) / inst.duration), t: t * spd, dur: inst.duration, tx, curr: c0, next: c1, photos });
  useLook(look);
  try {
    const moving = !!fr && (fr.alpha < 1 || fr.dx || fr.dy || fr.sx !== 1 || fr.sy !== 1 || fr.blur || fr.wipe || fr.glitch);
    if (!moving && !look.filter) {
      // fast path: straight onto the frame
      ctx.save();
      try { d.draw(args(ctx)); } finally { ctx.restore(); }
      return;
    }
    const lc = layerCtx(W, H);
    lc.save();
    try { d.draw(args(lc)); } finally { lc.restore(); }
    ctx.save();
    try {
      const filters: string[] = [];
      if (look.filter) filters.push(look.filter);
      const blurPx = fr && fr.blur > 0.3 ? (fr.blur * Math.min(W, H)) / 1080 : 0;
      let src: CanvasImageSource = layer as CanvasImageSource;
      if (blurPx >= 2) {
        filters.push(`blur(${(blurPx / 2).toFixed(1)}px)`);
        src = blurredHalf(W, H, filters.join(' '));
        filters.length = 0;
      } else if (blurPx > 0) filters.push(`blur(${blurPx.toFixed(1)}px)`);
      if (filters.length) (ctx as any).filter = filters.join(' ');
      if (fr) {
        const [bx0, by0, bx1, by1] = templateBox(d, W, H);
        const px = ((bx0 + bx1) / 2) * W, py = ((by0 + by1) / 2) * H;
        ctx.globalAlpha = Math.max(0, Math.min(1, fr.alpha));
        if (fr.wipe) {
          const x0 = bx0 * W, y0 = by0 * H, bw = (bx1 - bx0) * W, bh = (by1 - by0) * H;
          ctx.beginPath();
          if (fr.wipe.kind === 'right') ctx.rect(x0 - 2, 0, (bw + 4) * fr.wipe.k, H);
          else if (fr.wipe.kind === 'up') ctx.rect(0, y0 + bh - (bh + 4) * fr.wipe.k, W, (bh + 4) * fr.wipe.k);
          else ctx.arc(px, py, Math.hypot(bw, bh) * 0.5 * fr.wipe.k + 1, 0, Math.PI * 2);
          ctx.clip();
        }
        ctx.translate(px + fr.dx * W, py + fr.dy * H);
        if (fr.rot) ctx.rotate(fr.rot);
        ctx.scale(fr.sx, fr.sy);
        ctx.translate(-px, -py);
        if (fr.glitch && fr.glitch > 0.05) {
          const o = fr.glitch * Math.min(W, H) * 0.012;
          ctx.globalAlpha *= 0.55;
          ctx.drawImage(src, -o, 0, W, H);
          ctx.drawImage(src, o, 0, W, H);
          ctx.globalAlpha = Math.max(0, Math.min(1, fr.alpha));
        }
      }
      ctx.drawImage(src, 0, 0, W, H);
    } finally {
      ctx.restore();
    }
  } finally {
    useLook(TEMPLATE_LOOK_DEFAULT);
  }
}

const TEMPLATE_LOOK_DEFAULT: TemplateLook = templateLook('original');
