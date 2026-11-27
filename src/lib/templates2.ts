// 70 more professional templates (102 total), built as parametric families:
// Lower Thirds, Titles, Callouts, Social & CTA, Data & Info, Notes & Chats,
// Location & Time. Same renderer as the rest (preview == export).
// NOTE: helpers from ./templates are only used inside draw functions (this
// module is evaluated before templates.ts finishes — no top-level use).
import type { TemplateDef, TemplateDrawArgs } from './templates';
import { font, wrap, rr, shadowText, EASINGS, clamp01, lerp, SANS, SERIF, IMPACT, MONO, ACCENT, RED } from './templates';

type D = TemplateDrawArgs;
const f = (key: string, label: string, def: string, multiline = false) => ({ key, label, def, multiline });

// ─── Lower thirds (14) ───────────────────────────────────────────
type LT = { id: string; name: string; v: string };
const LOWER: LT[] = [
  { id: 'lt-bar', name: 'Lower Third · Accent Bar', v: 'bar' },
  { id: 'lt-glass', name: 'Lower Third · Glass', v: 'glass' },
  { id: 'lt-line', name: 'Lower Third · Underline', v: 'line' },
  { id: 'lt-news', name: 'Lower Third · News', v: 'news' },
  { id: 'lt-gold', name: 'Lower Third · Gold Serif', v: 'gold' },
  { id: 'lt-neon', name: 'Lower Third · Neon', v: 'neon' },
  { id: 'lt-split', name: 'Lower Third · Two-Tone', v: 'split' },
  { id: 'lt-slant', name: 'Lower Third · Slanted', v: 'slant' },
  { id: 'lt-box', name: 'Lower Third · Box Pop', v: 'box' },
  { id: 'lt-minimal', name: 'Lower Third · Minimal', v: 'minimal' },
  { id: 'lt-corner', name: 'Lower Third · Top Corner', v: 'corner' },
  { id: 'lt-pill', name: 'Lower Third · Pill Tag', v: 'pill' },
  { id: 'lt-doc', name: 'Lower Third · Documentary', v: 'doc' },
  { id: 'lt-tech', name: 'Lower Third · Tech Brackets', v: 'tech' },
];
function drawLower(v: string, { ctx, W, H, inP, outP, t, tx }: D) {
  const s = Math.min(W, H), e = EASINGS.easeOut(inP);
  const name = tx.name, title = tx.title;
  ctx.save(); ctx.globalAlpha = outP; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  const x = W * 0.06, y = v === 'corner' ? H * 0.08 : H * 0.76;
  font(ctx, 800, s * 0.048, v === 'gold' || v === 'doc' ? SERIF : v === 'tech' ? MONO : SANS);
  const nw = ctx.measureText(name).width;
  font(ctx, 500, s * 0.03, v === 'tech' ? MONO : SANS);
  const tw = ctx.measureText(title).width;
  const bw = Math.max(nw, tw) + s * 0.08, bh = s * 0.13;
  const nameF = () => font(ctx, 800, s * 0.048, v === 'gold' || v === 'doc' ? SERIF : v === 'tech' ? MONO : SANS);
  const titleF = () => font(ctx, 500, s * 0.03, v === 'tech' ? MONO : SANS);
  switch (v) {
    case 'bar': ctx.fillStyle = ACCENT; ctx.fillRect(x, y, s * 0.012, bh * e); ctx.fillStyle = 'rgba(10,12,16,0.85)'; ctx.fillRect(x + s * 0.012, y, (bw) * e, bh); break;
    case 'glass': ctx.fillStyle = 'rgba(255,255,255,0.14)'; rr(ctx, x, y, bw * e, bh, s * 0.02); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.5; ctx.stroke(); break;
    case 'line': ctx.fillStyle = '#fff'; ctx.fillRect(x, y + bh * 0.55, bw * e, Math.max(2, s * 0.004)); break;
    case 'news': ctx.fillStyle = RED; ctx.fillRect(x, y, bw * 0.55 * e, bh * 0.5); ctx.fillStyle = '#fff'; ctx.fillRect(x, y + bh * 0.5, bw * e, bh * 0.5); break;
    case 'gold': ctx.strokeStyle = ACCENT; ctx.lineWidth = s * 0.003; ctx.beginPath(); ctx.moveTo(x, y + bh * 0.52); ctx.lineTo(x + bw * e, y + bh * 0.52); ctx.stroke(); break;
    case 'neon': ctx.shadowColor = '#4df3ff'; ctx.shadowBlur = s * 0.03; ctx.strokeStyle = '#4df3ff'; ctx.lineWidth = s * 0.004; rr(ctx, x, y, bw * e, bh, s * 0.015); ctx.stroke(); ctx.shadowBlur = 0; break;
    case 'split': ctx.fillStyle = ACCENT; ctx.fillRect(x, y, (nw + s * 0.06) * e, bh * 0.55); ctx.fillStyle = '#111'; ctx.fillRect(x, y + bh * 0.55, (tw + s * 0.06) * e, bh * 0.45); break;
    case 'slant': ctx.fillStyle = 'rgba(15,17,22,0.9)'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (bw + s * 0.05) * e, y); ctx.lineTo(x + (bw) * e, y + bh); ctx.lineTo(x - s * 0.03, y + bh); ctx.closePath(); ctx.fill(); ctx.fillStyle = RED; ctx.fillRect(x - s * 0.03, y + bh - s * 0.008, bw * e, s * 0.008); break;
    case 'box': { const sc = EASINGS.back(inP); ctx.translate(x + bw / 2, y + bh / 2); ctx.scale(sc, sc); ctx.translate(-(x + bw / 2), -(y + bh / 2)); ctx.fillStyle = '#fff'; rr(ctx, x, y, bw, bh, s * 0.008); ctx.fill(); break; }
    case 'pill': ctx.fillStyle = 'rgba(124,92,255,0.92)'; rr(ctx, x, y + bh * 0.15, bw * e, bh * 0.7, bh); ctx.fill(); break;
    case 'doc': ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, y - s * 0.02, W, bh + s * 0.04); ctx.fillStyle = ACCENT; ctx.fillRect(x, y + bh * 0.5, s * 0.06 * e, s * 0.003); break;
    case 'tech': ctx.strokeStyle = '#7dffb0'; ctx.lineWidth = s * 0.004; const L = s * 0.03;
      ctx.beginPath(); ctx.moveTo(x + L, y); ctx.lineTo(x, y); ctx.lineTo(x, y + bh); ctx.lineTo(x + L, y + bh); ctx.moveTo(x + bw * e - L, y); ctx.lineTo(x + bw * e, y); ctx.lineTo(x + bw * e, y + bh); ctx.lineTo(x + bw * e - L, y + bh); ctx.stroke(); break;
    default: break;
  }
  const dark = v === 'news' || v === 'box';
  const tp = clamp01((inP - 0.3) / 0.7);
  ctx.globalAlpha = outP * tp;
  nameF(); ctx.fillStyle = v === 'box' ? '#111' : v === 'neon' ? '#e9fbff' : v === 'tech' ? '#7dffb0' : v === 'split' ? '#111' : v === 'news' ? '#fff' : '#fff';
  if (v !== 'line' && v !== 'gold' && v !== 'minimal' && v !== 'doc') shadowText(ctx, 0);
  if (v === 'line' || v === 'gold' || v === 'minimal' || v === 'doc') shadowText(ctx, s * 0.05);
  const pad = v === 'line' || v === 'gold' || v === 'minimal' ? 0 : s * 0.04;
  ctx.fillText(name, x + pad + (v === 'bar' ? s * 0.012 : 0), y + bh * (v === 'news' || v === 'split' ? 0.27 : 0.34));
  ctx.shadowBlur = 0; ctx.shadowColor = 'transparent';
  titleF(); ctx.fillStyle = dark ? (v === 'news' ? '#111' : '#444') : v === 'split' ? '#fff' : v === 'gold' ? ACCENT : 'rgba(255,255,255,0.82)';
  if (v === 'line' || v === 'gold' || v === 'minimal' || v === 'doc') shadowText(ctx, s * 0.04);
  ctx.fillText(title, x + pad + (v === 'bar' ? s * 0.012 : 0), y + bh * (v === 'news' || v === 'split' ? 0.77 : 0.74));
  void t;
  ctx.restore();
}

// ─── Titles (14) ─────────────────────────────────────────────────
const TITLES = [
  ['ti-bold', 'Title · Bold Center'], ['ti-serif', 'Title · Serif Elegant'], ['ti-outline', 'Title · Outline'], ['ti-stacked', 'Title · Stacked Words'],
  ['ti-spaced', 'Title · Wide Spacing'], ['ti-underline', 'Title · Underline Draw'], ['ti-boxed', 'Title · Boxed'], ['ti-corner', 'Title · Corner Card'],
  ['ti-bar', 'Title · Side Bar'], ['ti-bignum', 'Title · Big Number'], ['ti-split', 'Title · Split Reveal'], ['ti-zoom', 'Title · Zoom Through'],
  ['ti-neon', 'Title · Neon Sign'], ['ti-retro', 'Title · Retro 80s'],
] as const;
function drawTitle(v: string, { ctx, W, H, inP, outP, t, tx }: D) {
  const s = Math.min(W, H), e = EASINGS.easeOut(inP);
  ctx.save(); ctx.globalAlpha = outP; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const cx = W / 2, cy = H * 0.46;
  const title = tx.title, sub = tx.sub;
  const dim = () => { ctx.fillStyle = `rgba(0,0,0,${0.55 * Math.min(1, inP * 1.5)})`; ctx.fillRect(0, 0, W, H); };
  const subText = (y: number, col = 'rgba(255,255,255,0.85)', fam = SANS) => { ctx.globalAlpha = outP * clamp01((inP - 0.4) / 0.6); font(ctx, 500, s * 0.034, fam); ctx.fillStyle = col; ctx.fillText(sub, cx, y); ctx.globalAlpha = outP; };
  switch (v) {
    case 'ti-bold': dim(); font(ctx, 900, s * 0.11, IMPACT); ctx.fillStyle = '#fff'; ctx.globalAlpha = outP * e; ctx.translate(cx, cy); ctx.scale(lerp(1.3, 1, e), lerp(1.3, 1, e)); ctx.fillText(title.toUpperCase(), 0, 0); ctx.setTransform(1, 0, 0, 1, 0, 0); subText(cy + s * 0.1); break;
    case 'ti-serif': dim(); font(ctx, 400, s * 0.09, SERIF, true); ctx.fillStyle = '#f5f1e8'; ctx.globalAlpha = outP * e; ctx.fillText(title, cx, cy + (1 - e) * s * 0.03); ctx.fillStyle = ACCENT; ctx.fillRect(cx - s * 0.1 * e, cy + s * 0.07, s * 0.2 * e, 2); subText(cy + s * 0.12, '#cfc8b8', SERIF); break;
    case 'ti-outline': dim(); font(ctx, 900, s * 0.12, IMPACT); ctx.lineWidth = s * 0.004; ctx.strokeStyle = '#fff'; ctx.globalAlpha = outP; ctx.strokeText(title.toUpperCase(), cx, cy); ctx.fillStyle = ACCENT; ctx.save(); ctx.beginPath(); ctx.rect(0, cy + s * 0.07 - s * 0.14 * e, W, s * 0.14 * e); ctx.clip(); ctx.fillText(title.toUpperCase(), cx, cy); ctx.restore(); subText(cy + s * 0.11); break;
    case 'ti-stacked': { dim(); const words = title.toUpperCase().split(/\s+/).slice(0, 4); font(ctx, 900, s * 0.1, IMPACT); words.forEach((w, i) => { const p = EASINGS.back(clamp01((t - i * 0.15) / 0.4)); ctx.globalAlpha = outP * clamp01(p); ctx.fillStyle = i % 2 ? ACCENT : '#fff'; ctx.fillText(w, cx + (1 - p) * (i % 2 ? W : -W) * 0.3, H / 2 + (i - (words.length - 1) / 2) * s * 0.1); }); break; }
    case 'ti-spaced': dim(); font(ctx, 300, s * 0.07, SANS); ctx.fillStyle = '#fff'; ctx.globalAlpha = outP * e; (ctx as any).letterSpacing = `${Math.round(s * 0.03 * (2 - e))}px`; ctx.fillText(title.toUpperCase(), cx, cy); (ctx as any).letterSpacing = '0px'; subText(cy + s * 0.09); break;
    case 'ti-underline': { dim(); font(ctx, 800, s * 0.085, SANS); ctx.fillStyle = '#fff'; ctx.fillText(title, cx, cy); const w = ctx.measureText(title).width; ctx.strokeStyle = RED; ctx.lineWidth = s * 0.01; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(cx - w / 2, cy + s * 0.06); ctx.lineTo(cx - w / 2 + w * EASINGS.easeInOut(clamp01((t - 0.2) / 0.6)), cy + s * 0.06 + Math.sin(t * 3) * 2); ctx.stroke(); subText(cy + s * 0.12); break; }
    case 'ti-boxed': { font(ctx, 900, s * 0.08, SANS); const w = ctx.measureText(title.toUpperCase()).width + s * 0.1; ctx.fillStyle = '#fff'; ctx.fillRect(cx - w / 2, cy - s * 0.07, w * e, s * 0.14); ctx.fillStyle = '#111'; ctx.globalAlpha = outP * clamp01((inP - 0.5) * 2); ctx.fillText(title.toUpperCase(), cx, cy + s * 0.005); ctx.globalAlpha = outP; ctx.fillStyle = '#111'; ctx.fillRect(cx - w / 2, cy + s * 0.07, w * e, s * 0.05); ctx.fillStyle = '#fff'; font(ctx, 600, s * 0.028, SANS); ctx.fillText(sub, cx, cy + s * 0.095); break; }
    case 'ti-corner': { const x = W * 0.06, y = H * 0.1; ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(10,12,16,0.85)'; ctx.fillRect(x - s * 0.02, y - s * 0.02, (W * 0.45) * e, s * 0.2); font(ctx, 900, s * 0.06, SANS); ctx.fillStyle = '#fff'; ctx.globalAlpha = outP * e; ctx.textBaseline = 'top'; ctx.fillText(title, x, y); font(ctx, 500, s * 0.03, SANS); ctx.fillStyle = ACCENT; ctx.fillText(sub, x, y + s * 0.09); break; }
    case 'ti-bar': { ctx.textAlign = 'left'; const x = W * 0.12; ctx.fillStyle = ACCENT; ctx.fillRect(x - s * 0.04, cy - s * 0.09 * e, s * 0.012, s * 0.18 * e); font(ctx, 900, s * 0.085, SANS); ctx.fillStyle = '#fff'; shadowText(ctx, s * 0.06); ctx.globalAlpha = outP * e; ctx.fillText(title, x + (1 - e) * s * 0.1, cy - s * 0.025); font(ctx, 500, s * 0.035, SANS); ctx.fillStyle = '#ddd'; ctx.fillText(sub, x, cy + s * 0.06); break; }
    case 'ti-bignum': { dim(); const n = (title.match(/\d+/) || ['1'])[0]; font(ctx, 900, s * 0.5, IMPACT); ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillText(n, cx, cy); font(ctx, 900, s * 0.08, SANS); ctx.fillStyle = '#fff'; ctx.globalAlpha = outP * e; ctx.fillText(title.replace(n, '').trim() || title, cx, cy); subText(cy + s * 0.09, ACCENT); break; }
    case 'ti-split': { ctx.fillStyle = '#0b0c0f'; ctx.fillRect(0, 0, W, H / 2 * (1 - e) ); ctx.fillRect(0, H - H / 2 * (1 - e), W, H / 2 * (1 - e)); font(ctx, 900, s * 0.09, SANS); ctx.fillStyle = '#fff'; shadowText(ctx, s * 0.06); ctx.save(); ctx.beginPath(); ctx.rect(0, cy - s * 0.06, W, s * 0.06); ctx.clip(); ctx.fillText(title.toUpperCase(), cx - (1 - e) * W * 0.3, cy); ctx.restore(); ctx.save(); ctx.beginPath(); ctx.rect(0, cy, W, s * 0.06); ctx.clip(); ctx.fillText(title.toUpperCase(), cx + (1 - e) * W * 0.3, cy); ctx.restore(); subText(cy + s * 0.1); break; }
    case 'ti-zoom': { dim(); const sc = lerp(6, 1, EASINGS.easeOut(clamp01(t / 0.7))); ctx.globalAlpha = outP * clamp01(t / 0.3); font(ctx, 900, s * 0.1, IMPACT); ctx.fillStyle = '#fff'; ctx.translate(cx, cy); ctx.scale(sc, sc); ctx.fillText(title.toUpperCase(), 0, 0); ctx.setTransform(1, 0, 0, 1, 0, 0); subText(cy + s * 0.1); break; }
    case 'ti-neon': { ctx.fillStyle = 'rgba(5,5,12,0.75)'; ctx.fillRect(0, 0, W, H); const on = t > 0.3 && !(t > 0.5 && t < 0.58) ? 1 : 0.25; font(ctx, 400, s * 0.1, '"Segoe Script", "Brush Script MT", cursive'); ctx.shadowColor = '#ff3df2'; ctx.shadowBlur = s * 0.05 * on; ctx.fillStyle = on > 0.5 ? '#ffd6fb' : '#6b3d68'; ctx.fillText(title, cx, cy); ctx.shadowColor = '#4df3ff'; ctx.shadowBlur = s * 0.03 * on; font(ctx, 600, s * 0.035, SANS); ctx.fillStyle = on > 0.5 ? '#d9fbff' : '#355'; ctx.fillText(sub.toUpperCase(), cx, cy + s * 0.1); break; }
    case 'ti-retro': { ctx.fillStyle = 'rgba(20,6,40,0.8)'; ctx.fillRect(0, 0, W, H); ctx.strokeStyle = 'rgba(255,60,200,0.5)'; ctx.lineWidth = 1; for (let i = 0; i < 12; i++) { const yy = H * 0.62 + Math.pow(i / 12, 2) * H * 0.38 + ((t * 30) % 12) * (i / 12); ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke(); } for (let i = -8; i <= 8; i++) { ctx.beginPath(); ctx.moveTo(cx + i * W * 0.02, H * 0.62); ctx.lineTo(cx + i * W * 0.12, H); ctx.stroke(); } const g = ctx.createLinearGradient(0, cy - s * 0.06, 0, cy + s * 0.06); g.addColorStop(0, '#ffe4f3'); g.addColorStop(0.5, '#ff4fd8'); g.addColorStop(1, '#5b2bff'); font(ctx, 900, s * 0.11, IMPACT); ctx.fillStyle = g; ctx.globalAlpha = outP * e; ctx.fillText(title.toUpperCase(), cx, cy - (1 - e) * s * 0.05); font(ctx, 400, s * 0.04, '"Segoe Script", cursive'); ctx.fillStyle = '#7df9ff'; ctx.fillText(sub, cx + s * 0.05, cy + s * 0.08); break; }
  }
  ctx.restore();
}

// ─── Callouts (10) ───────────────────────────────────────────────
const CALLOUTS = [
  ['co-pulse', 'Callout · Pulse Circle'], ['co-box', 'Callout · Highlight Box'], ['co-marker', 'Callout · Marker Underline'], ['co-bracket', 'Callout · Brackets'],
  ['co-magnify', 'Callout · Magnifier'], ['co-step', 'Callout · Numbered Step'], ['co-tag', 'Callout · Tag Pin'], ['co-cross', 'Callout · Cross Out'],
  ['co-check', 'Callout · Check Mark'], ['co-question', 'Callout · Question Mark'],
] as const;
function drawCallout(v: string, { ctx, W, H, inP, outP, t, tx, curr }: D) {
  const s = Math.min(W, H), px = W * (parseFloat(tx.x) || 0.5), py = H * (parseFloat(tx.y) || 0.45), e = EASINGS.easeOut(inP);
  ctx.save(); ctx.globalAlpha = outP; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const label = (lx: number, ly: number, col = '#ffd84d', txt = '#111') => { font(ctx, 800, s * 0.038, SANS); const w = ctx.measureText(tx.label).width + s * 0.05; ctx.globalAlpha = outP * clamp01((inP - 0.4) / 0.6); ctx.fillStyle = col; rr(ctx, lx, ly, w, s * 0.07, s * 0.01); ctx.fill(); ctx.fillStyle = txt; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(tx.label, lx + s * 0.025, ly + s * 0.036); ctx.globalAlpha = outP; };
  const R = s * 0.12;
  switch (v) {
    case 'co-pulse': for (let k = 0; k < 3; k++) { const ph = ((t * 0.8 + k / 3) % 1); ctx.strokeStyle = `rgba(255,216,77,${1 - ph})`; ctx.lineWidth = s * 0.008; ctx.beginPath(); ctx.arc(px, py, R * (0.6 + ph * 0.8) * e, 0, Math.PI * 2); ctx.stroke(); } label(px + R * 1.1, py - s * 0.035); break;
    case 'co-box': { ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.rect(px - R * 1.4 * e, py - R * e, R * 2.8 * e, R * 2 * e); ctx.fill('evenodd'); ctx.strokeStyle = '#ffd84d'; ctx.lineWidth = s * 0.006; ctx.strokeRect(px - R * 1.4 * e, py - R * e, R * 2.8 * e, R * 2 * e); label(px - R * 1.4, py + R + s * 0.02); break; }
    case 'co-marker': { const w = R * 3, p = EASINGS.easeInOut(clamp01(t / 0.6)); ctx.strokeStyle = 'rgba(255,216,77,0.75)'; ctx.lineWidth = s * 0.03; ctx.beginPath(); ctx.moveTo(px - w / 2, py); ctx.lineTo(px - w / 2 + w * p, py + Math.sin(t * 4) * 2); ctx.stroke(); label(px - w / 2, py + s * 0.04); break; }
    case 'co-bracket': { const L = s * 0.05, dx = R * 1.3 + (1 - e) * s * 0.1, dy = R; ctx.strokeStyle = '#fff'; ctx.lineWidth = s * 0.008; for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { ctx.beginPath(); ctx.moveTo(px + sx * dx, py + sy * dy - sy * L); ctx.lineTo(px + sx * dx, py + sy * dy); ctx.lineTo(px + sx * dx - sx * L, py + sy * dy); ctx.stroke(); } label(px - dx, py + dy + s * 0.02, '#fff'); break; }
    case 'co-magnify': { const r = R * 1.2 * EASINGS.back(inP); ctx.save(); ctx.beginPath(); ctx.arc(W * 0.75, H * 0.4, r, 0, Math.PI * 2); ctx.clip(); if (curr) { const a: any = curr; const sw = a.videoWidth || a.naturalWidth || a.width, sh = a.videoHeight || a.naturalHeight || a.height; const z = 2.4 * Math.max(W / sw, H / sh); try { ctx.drawImage(curr as any, W * 0.75 - (px / W) * sw * z, H * 0.4 - (py / H) * sh * z, sw * z, sh * z); } catch { /* */ } } ctx.restore(); ctx.strokeStyle = '#fff'; ctx.lineWidth = s * 0.008; ctx.beginPath(); ctx.arc(W * 0.75, H * 0.4, r, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = s * 0.003; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.arc(px, py, R * 0.4, 0, Math.PI * 2); ctx.moveTo(px + R * 0.4, py); ctx.lineTo(W * 0.75 - r, H * 0.4); ctx.stroke(); ctx.setLineDash([]); label(W * 0.75 - r, H * 0.4 + r + s * 0.02, '#fff'); break; }
    case 'co-step': { const n = tx.label.match(/^\d+/)?.[0] || '1'; const sc = EASINGS.back(inP); ctx.translate(px, py); ctx.scale(sc, sc); ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(0, 0, s * 0.05, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#fff'; font(ctx, 900, s * 0.05, SANS); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(n, 0, s * 0.002); ctx.setTransform(1, 0, 0, 1, 0, 0); font(ctx, 700, s * 0.036, SANS); ctx.textAlign = 'left'; ctx.fillStyle = '#fff'; shadowText(ctx, s * 0.05); ctx.globalAlpha = outP * clamp01((inP - 0.4) / 0.6); ctx.fillText(tx.label.replace(/^\d+\.?\s*/, ''), px + s * 0.07, py); break; }
    case 'co-tag': { const y = lerp(py - s * 0.2, py, EASINGS.back(inP)); ctx.strokeStyle = '#fff'; ctx.lineWidth = s * 0.004; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + s * 0.08, y - s * 0.1); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(px, py, s * 0.012, 0, Math.PI * 2); ctx.fill(); label(px + s * 0.08, y - s * 0.135, '#fff'); break; }
    case 'co-cross': { const p = EASINGS.easeInOut(clamp01(t / 0.35)), p2 = EASINGS.easeInOut(clamp01((t - 0.3) / 0.35)); ctx.strokeStyle = RED; ctx.lineWidth = s * 0.018; ctx.beginPath(); ctx.moveTo(px - R, py - R); ctx.lineTo(px - R + 2 * R * p, py - R + 2 * R * p); ctx.stroke(); if (p2 > 0) { ctx.beginPath(); ctx.moveTo(px + R, py - R); ctx.lineTo(px + R - 2 * R * p2, py - R + 2 * R * p2); ctx.stroke(); } label(px - R, py + R + s * 0.03, RED, '#fff'); break; }
    case 'co-check': { const p = EASINGS.easeInOut(clamp01(t / 0.5)); ctx.strokeStyle = '#3ddc84'; ctx.lineWidth = s * 0.02; ctx.beginPath(); const pts = [[px - R * 0.6, py], [px - R * 0.15, py + R * 0.5], [px + R * 0.8, py - R * 0.6]]; ctx.moveTo(pts[0][0], pts[0][1]); if (p < 0.4) ctx.lineTo(lerp(pts[0][0], pts[1][0], p / 0.4), lerp(pts[0][1], pts[1][1], p / 0.4)); else { ctx.lineTo(pts[1][0], pts[1][1]); ctx.lineTo(lerp(pts[1][0], pts[2][0], (p - 0.4) / 0.6), lerp(pts[1][1], pts[2][1], (p - 0.4) / 0.6)); } ctx.stroke(); label(px - R * 0.6, py + R * 0.8, '#3ddc84', '#062'); break; }
    case 'co-question': { const sc = EASINGS.back(inP); ctx.translate(px, py); ctx.scale(sc, sc); ctx.rotate(Math.sin(t * 3) * 0.08); font(ctx, 900, s * 0.22, IMPACT); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffd84d'; ctx.strokeStyle = '#000'; ctx.lineWidth = s * 0.012; ctx.strokeText('?', 0, 0); ctx.fillText('?', 0, 0); ctx.setTransform(1, 0, 0, 1, 0, 0); label(px + s * 0.08, py + s * 0.06); break; }
  }
  ctx.restore();
}

// ─── Social & CTA (10) ───────────────────────────────────────────
const SOCIAL = [
  ['so-like', 'CTA · Like Button'], ['so-comment', 'CTA · Comment Prompt'], ['so-share', 'CTA · Share'], ['so-follow', 'CTA · Follow Handle'],
  ['so-bell', 'CTA · Bell Reminder'], ['so-link', 'CTA · Link Below'], ['so-next', 'CTA · Watch Next'], ['so-stay', 'CTA · Watch Till End'],
  ['so-poll', 'CTA · Poll'], ['so-rating', 'CTA · Star Rating'],
] as const;
function drawSocial(v: string, { ctx, W, H, inP, outP, t, tx }: D) {
  const s = Math.min(W, H), sc = EASINGS.back(inP);
  ctx.save(); ctx.globalAlpha = outP; ctx.textBaseline = 'middle';
  const cx = W / 2, by = H * 0.78;
  const pill = (txt: string, col: string, x = cx, y = by, txtCol = '#fff') => { font(ctx, 800, s * 0.04, SANS); const w = ctx.measureText(txt).width + s * 0.12, h = s * 0.09; ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc); ctx.fillStyle = col; rr(ctx, -w / 2, -h / 2, w, h, h / 2); ctx.fill(); ctx.fillStyle = txtCol; ctx.textAlign = 'center'; ctx.fillText(txt, s * 0.02, 0); ctx.restore(); return w; };
  switch (v) {
    case 'so-like': { const w = pill(tx.text || 'LIKE', '#2b6cff'); const pop = t > 1.2 ? EASINGS.back(clamp01((t - 1.2) / 0.3)) : 0; ctx.save(); ctx.translate(cx - w / 2 + s * 0.06, by); ctx.scale(sc * (1 + 0.3 * pop * (1 - clamp01((t - 1.5) / 0.4))), sc); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(-s * 0.018, s * 0.015); ctx.lineTo(-s * 0.018, -s * 0.005); ctx.lineTo(-s * 0.005, -s * 0.005); ctx.lineTo(s * 0.002, -s * 0.025); ctx.lineTo(s * 0.012, -s * 0.02); ctx.lineTo(s * 0.008, -s * 0.005); ctx.lineTo(s * 0.022, -s * 0.005); ctx.lineTo(s * 0.018, s * 0.015); ctx.closePath(); ctx.fill(); ctx.restore(); break; }
    case 'so-comment': { ctx.save(); ctx.translate(cx, by - s * 0.02); ctx.scale(sc, sc); font(ctx, 600, s * 0.036, SANS); const w = ctx.measureText(tx.text).width + s * 0.08; ctx.fillStyle = '#fff'; rr(ctx, -w / 2, -s * 0.05, w, s * 0.1, s * 0.03); ctx.fill(); ctx.beginPath(); ctx.moveTo(-w / 2 + s * 0.05, s * 0.05); ctx.lineTo(-w / 2 + s * 0.04, s * 0.085); ctx.lineTo(-w / 2 + s * 0.08, s * 0.05); ctx.fill(); ctx.fillStyle = '#111'; ctx.textAlign = 'center'; ctx.fillText(tx.text, 0, 0); ctx.restore(); break; }
    case 'so-share': pill(tx.text || 'SHARE THIS', '#18a957'); for (let k = 0; k < 3; k++) { const p = clamp01((t - 0.6 - k * 0.15) / 0.6); if (p <= 0 || p >= 1) continue; ctx.globalAlpha = outP * (1 - p); ctx.fillStyle = '#18a957'; ctx.beginPath(); ctx.arc(cx + s * 0.15 + p * s * 0.15, by - p * s * 0.15 * (k + 1) / 2, s * 0.012, 0, Math.PI * 2); ctx.fill(); } break;
    case 'so-follow': { ctx.save(); ctx.translate(W * 0.06, H * 0.82); ctx.scale(sc, sc); ctx.fillStyle = 'rgba(10,12,16,0.85)'; font(ctx, 700, s * 0.04, SANS); const w = ctx.measureText(tx.text).width + s * 0.17; rr(ctx, 0, -s * 0.05, w, s * 0.1, s * 0.05); ctx.fill(); ctx.fillStyle = '#7c5cff'; ctx.beginPath(); ctx.arc(s * 0.05, 0, s * 0.032, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.fillText(tx.text, s * 0.1, 0); ctx.restore(); break; }
    case 'so-bell': { ctx.save(); ctx.translate(cx, H * 0.45); ctx.scale(sc * 1.6, sc * 1.6); ctx.rotate(Math.sin(t * 18) * 0.3 * Math.max(0, 1 - t / 2)); ctx.fillStyle = '#ffd84d'; ctx.beginPath(); ctx.arc(0, -s * 0.01, s * 0.04, Math.PI, 0); ctx.lineTo(s * 0.05, s * 0.035); ctx.lineTo(-s * 0.05, s * 0.035); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.arc(0, s * 0.048, s * 0.012, 0, Math.PI * 2); ctx.fill(); ctx.restore(); font(ctx, 800, s * 0.04, SANS); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; shadowText(ctx, s * 0.05); ctx.globalAlpha = outP * clamp01((inP - 0.4) / 0.6); ctx.fillText(tx.text, cx, H * 0.62); break; }
    case 'so-link': { pill(tx.text || 'LINK IN DESCRIPTION', '#111'); const a = by + s * 0.08 + Math.sin(t * 6) * s * 0.012; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(cx - s * 0.03, a); ctx.lineTo(cx + s * 0.03, a); ctx.lineTo(cx, a + s * 0.035); ctx.closePath(); ctx.fill(); break; }
    case 'so-next': { const cw = s * 0.42, ch = cw * 0.5625, x = W - cw - W * 0.05 + (1 - EASINGS.easeOut(inP)) * W * 0.4, y = H * 0.55; ctx.fillStyle = 'rgba(10,12,16,0.9)'; rr(ctx, x - s * 0.015, y - s * 0.06, cw + s * 0.03, ch + s * 0.08, s * 0.015); ctx.fill(); ctx.fillStyle = '#2a2e38'; ctx.fillRect(x, y, cw, ch); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(x + cw / 2 - s * 0.03, y + ch / 2 - s * 0.04); ctx.lineTo(x + cw / 2 + s * 0.04, y + ch / 2); ctx.lineTo(x + cw / 2 - s * 0.03, y + ch / 2 + s * 0.04); ctx.fill(); font(ctx, 800, s * 0.03, SANS); ctx.textAlign = 'left'; ctx.fillText(tx.text || 'WATCH NEXT', x, y - s * 0.03); break; }
    case 'so-stay': { pill(tx.text || 'WAIT FOR THE END…', RED); const w = s * 0.5; ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(cx - w / 2, by + s * 0.07, w, s * 0.01); ctx.fillStyle = '#fff'; ctx.fillRect(cx - w / 2, by + s * 0.07, w * clamp01(t / 3), s * 0.01); break; }
    case 'so-poll': { const opts = (tx.text || 'Yes, No').split(',').map((x) => x.trim()).slice(0, 3); const vals = (tx.sub || '62, 38').split(',').map((x) => parseFloat(x) || 0); const total = vals.reduce((a, b) => a + b, 0) || 1; const w = s * 0.6, x = cx - w / 2; ctx.fillStyle = 'rgba(10,12,16,0.88)'; rr(ctx, x - s * 0.03, H * 0.3, w + s * 0.06, s * 0.12 * opts.length + s * 0.05, s * 0.02); ctx.fill(); opts.forEach((o, i) => { const y = H * 0.3 + s * 0.04 + i * s * 0.12; const pv = (vals[i] || 0) / total; const p = EASINGS.easeOut(clamp01((t - 0.3 - i * 0.15) / 0.8)); ctx.fillStyle = 'rgba(124,92,255,0.35)'; rr(ctx, x, y, w * pv * p, s * 0.09, s * 0.015); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 1; rr(ctx, x, y, w, s * 0.09, s * 0.015); ctx.stroke(); font(ctx, 700, s * 0.035, SANS); ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.fillText(o, x + s * 0.02, y + s * 0.045); ctx.textAlign = 'right'; ctx.fillText(`${Math.round(pv * 100 * p)}%`, x + w - s * 0.02, y + s * 0.045); }); break; }
    case 'so-rating': { const stars = Math.max(0, Math.min(5, parseFloat(tx.sub) || 4.5)); for (let i = 0; i < 5; i++) { const p = EASINGS.back(clamp01((t - i * 0.12) / 0.35)); const x = cx + (i - 2) * s * 0.1, y = H * 0.45; ctx.save(); ctx.translate(x, y); ctx.scale(p, p); ctx.fillStyle = i + 1 <= stars ? '#ffd84d' : i < stars ? '#ffe9a0' : 'rgba(255,255,255,0.25)'; ctx.beginPath(); for (let k = 0; k < 10; k++) { const r = k % 2 ? s * 0.02 : s * 0.045, a = -Math.PI / 2 + (k * Math.PI) / 5; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.fill(); ctx.restore(); } font(ctx, 700, s * 0.04, SANS); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; shadowText(ctx, s * 0.05); ctx.globalAlpha = outP * clamp01((t - 0.7) / 0.4); ctx.fillText(tx.text, cx, H * 0.58); break; }
  }
  ctx.restore();
}

// ─── Data & Info (10) ────────────────────────────────────────────
const DATA = [
  ['da-bars', 'Data · Bar Chart'], ['da-donut', 'Data · Donut %'], ['da-progress', 'Data · Progress Bar'], ['da-stats', 'Data · Three Stats'],
  ['da-compare', 'Data · Compare Bars'], ['da-steps', 'Data · 1-2-3 Steps'], ['da-checklist', 'Data · Checklist'], ['da-proscons', 'Data · Pros & Cons'],
  ['da-calendar', 'Data · Calendar Date'], ['da-clock', 'Data · Clock Time'],
] as const;
function drawData(v: string, { ctx, W, H, inP, outP, t, tx }: D) {
  const s = Math.min(W, H), e = EASINGS.easeOut(inP);
  ctx.save(); ctx.globalAlpha = outP; ctx.textBaseline = 'middle';
  const panel = (x: number, y: number, w: number, h: number) => { ctx.fillStyle = 'rgba(10,12,16,0.88)'; rr(ctx, x, y, w * e, h, s * 0.02); ctx.fill(); };
  const title = (x: number, y: number, align: CanvasTextAlign = 'left') => { font(ctx, 800, s * 0.04, SANS); ctx.fillStyle = '#fff'; ctx.textAlign = align; ctx.fillText(tx.title, x, y); };
  const list = (str: string) => str.split(',').map((x) => x.trim()).filter(Boolean);
  switch (v) {
    case 'da-bars': { const labels = list(tx.labels), vals = list(tx.values).map(parseFloat); const max = Math.max(1, ...vals); const w = W * 0.6, h = H * 0.5, x = W * 0.2, y = H * 0.22; panel(x - s * 0.03, y - s * 0.06, w + s * 0.06, h + s * 0.14); title(x, y - s * 0.01); const n = Math.max(1, labels.length), bw = (w / n) * 0.6; labels.forEach((l, i) => { const p = EASINGS.easeOut(clamp01((t - 0.3 - i * 0.12) / 0.7)); const bh = (h * 0.7) * ((vals[i] || 0) / max) * p; const bx = x + (i + 0.2) * (w / n); ctx.fillStyle = i === vals.indexOf(max) ? ACCENT : '#7c5cff'; ctx.fillRect(bx, y + h - bh, bw, bh); font(ctx, 600, s * 0.026, SANS); ctx.fillStyle = '#ccc'; ctx.textAlign = 'center'; ctx.fillText(l, bx + bw / 2, y + h + s * 0.03); ctx.fillStyle = '#fff'; ctx.fillText(String(Math.round((vals[i] || 0) * p)), bx + bw / 2, y + h - bh - s * 0.025); }); break; }
    case 'da-donut': { const pct = Math.max(0, Math.min(100, parseFloat(tx.values) || 0)); const p = EASINGS.easeOut(clamp01((t - 0.2) / 1.2)); const cx = W / 2, cy = H * 0.45, r = s * 0.17; ctx.lineWidth = s * 0.045; ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); ctx.strokeStyle = ACCENT; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (pct / 100) * p); ctx.stroke(); font(ctx, 900, s * 0.08, SANS); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(`${Math.round(pct * p)}%`, cx, cy); title(cx, cy + r + s * 0.08, 'center'); break; }
    case 'da-progress': { const pct = Math.max(0, Math.min(100, parseFloat(tx.values) || 0)); const p = EASINGS.easeOut(clamp01((t - 0.2) / 1.2)); const w = W * 0.6, x = W * 0.2, y = H * 0.75; panel(x - s * 0.03, y - s * 0.09, w + s * 0.06, s * 0.17); title(x, y - s * 0.04); ctx.fillStyle = 'rgba(255,255,255,0.15)'; rr(ctx, x, y, w, s * 0.03, s * 0.015); ctx.fill(); ctx.fillStyle = '#3ddc84'; rr(ctx, x, y, w * (pct / 100) * p, s * 0.03, s * 0.015); ctx.fill(); font(ctx, 800, s * 0.035, SANS); ctx.textAlign = 'right'; ctx.fillStyle = '#fff'; ctx.fillText(`${Math.round(pct * p)}%`, x + w, y - s * 0.04); break; }
    case 'da-stats': { const labels = list(tx.labels), vals = list(tx.values); const w = W * 0.8, x = W * 0.1, y = H * 0.36; panel(x, y, w, s * 0.26); for (let i = 0; i < 3; i++) { const p = EASINGS.back(clamp01((t - 0.3 - i * 0.15) / 0.4)); const cx = x + w * (i + 0.5) / 3; ctx.save(); ctx.translate(cx, y + s * 0.1); ctx.scale(p, p); font(ctx, 900, s * 0.07, SANS); ctx.fillStyle = i === 1 ? ACCENT : '#fff'; ctx.textAlign = 'center'; ctx.fillText(vals[i] || '—', 0, 0); ctx.restore(); font(ctx, 500, s * 0.028, SANS); ctx.fillStyle = '#bbb'; ctx.textAlign = 'center'; ctx.fillText(labels[i] || '', cx, y + s * 0.19); } break; }
    case 'da-compare': { const labels = list(tx.labels), vals = list(tx.values).map(parseFloat); const max = Math.max(1, ...vals); const w = W * 0.6, x = W * 0.2, y = H * 0.32; panel(x - s * 0.03, y - s * 0.08, w + s * 0.06, s * 0.08 + labels.length * s * 0.11 + s * 0.03); title(x, y - s * 0.035); labels.forEach((l, i) => { const p = EASINGS.easeOut(clamp01((t - 0.3 - i * 0.15) / 0.8)); const yy = y + s * 0.02 + i * s * 0.11; font(ctx, 600, s * 0.03, SANS); ctx.fillStyle = '#ddd'; ctx.textAlign = 'left'; ctx.fillText(l, x, yy); ctx.fillStyle = i ? '#7c5cff' : ACCENT; rr(ctx, x, yy + s * 0.025, w * 0.85 * ((vals[i] || 0) / max) * p, s * 0.04, s * 0.01); ctx.fill(); ctx.fillStyle = '#fff'; ctx.textAlign = 'right'; ctx.fillText(String(Math.round((vals[i] || 0) * p)), x + w, yy + s * 0.045); }); break; }
    case 'da-steps': { const items = list(tx.labels).slice(0, 4); const x = W * 0.12, y = H * 0.25; title(x, y - s * 0.06); items.forEach((it, i) => { const p = EASINGS.easeOut(clamp01((t - 0.3 - i * 0.35) / 0.4)); const yy = y + i * s * 0.12; ctx.globalAlpha = outP * p; ctx.fillStyle = ACCENT; ctx.beginPath(); ctx.arc(x + s * 0.035 - (1 - p) * s * 0.1, yy + s * 0.035, s * 0.035, 0, Math.PI * 2); ctx.fill(); font(ctx, 900, s * 0.035, SANS); ctx.fillStyle = '#111'; ctx.textAlign = 'center'; ctx.fillText(String(i + 1), x + s * 0.035 - (1 - p) * s * 0.1, yy + s * 0.037); font(ctx, 700, s * 0.04, SANS); ctx.fillStyle = '#fff'; shadowText(ctx, s * 0.04); ctx.textAlign = 'left'; ctx.fillText(it, x + s * 0.1, yy + s * 0.035); ctx.shadowBlur = 0; }); break; }
    case 'da-checklist': { const items = list(tx.labels).slice(0, 5); const x = W * 0.15, y = H * 0.22; panel(x - s * 0.04, y - s * 0.08, W * 0.7, s * 0.1 + items.length * s * 0.1); title(x, y - s * 0.03); items.forEach((it, i) => { const yy = y + s * 0.05 + i * s * 0.1; const p = clamp01((t - 0.4 - i * 0.35) / 0.3); ctx.strokeStyle = '#fff'; ctx.lineWidth = s * 0.004; ctx.strokeRect(x, yy - s * 0.02, s * 0.04, s * 0.04); if (p > 0) { ctx.strokeStyle = '#3ddc84'; ctx.lineWidth = s * 0.008; ctx.beginPath(); ctx.moveTo(x + s * 0.006, yy); ctx.lineTo(x + s * 0.017, yy + s * 0.013 * Math.min(1, p * 2)); if (p > 0.5) ctx.lineTo(x + s * 0.017 + s * 0.03 * (p - 0.5) * 2, yy + s * 0.013 - s * 0.035 * (p - 0.5) * 2); ctx.stroke(); } font(ctx, 600, s * 0.036, SANS); ctx.fillStyle = p > 0 ? '#fff' : '#999'; ctx.textAlign = 'left'; ctx.fillText(it, x + s * 0.07, yy); }); break; }
    case 'da-proscons': { const pros = list(tx.labels).slice(0, 3), cons = list(tx.values).slice(0, 3); const w = W * 0.38, y = H * 0.25; [[pros, W * 0.08, '#3ddc84', 'PROS'], [cons, W * 0.54, RED, 'CONS']].forEach(([arr, x, col, head], k) => { const a = arr as string[]; const xx = x as number; ctx.fillStyle = 'rgba(10,12,16,0.88)'; rr(ctx, xx, y - (1 - e) * H * 0.2 * (k ? -1 : 1), w, s * 0.12 + a.length * s * 0.09, s * 0.02); ctx.fill(); ctx.fillStyle = col as string; ctx.fillRect(xx, y, w, s * 0.008); font(ctx, 900, s * 0.04, SANS); ctx.textAlign = 'left'; ctx.fillText(head as string, xx + s * 0.03, y + s * 0.05); a.forEach((it, i) => { ctx.globalAlpha = outP * clamp01((t - 0.5 - i * 0.25) / 0.3); font(ctx, 600, s * 0.032, SANS); ctx.fillStyle = '#eee'; ctx.fillText(`${k ? '✕' : '✓'}  ${it}`, xx + s * 0.03, y + s * 0.12 + i * s * 0.09); ctx.globalAlpha = outP; }); }); break; }
    case 'da-calendar': { const d = (tx.values || 'JUN 14').toUpperCase().split(/\s+/); const cx = W / 2, cy = H * 0.42, w = s * 0.3, h = s * 0.32; const flip = EASINGS.easeOut(clamp01(t / 0.6)); ctx.save(); ctx.translate(cx, cy); ctx.scale(1, flip); ctx.fillStyle = '#f5f2ea'; rr(ctx, -w / 2, -h / 2, w, h, s * 0.02); ctx.fill(); ctx.fillStyle = RED; ctx.fillRect(-w / 2, -h / 2, w, h * 0.28); font(ctx, 800, s * 0.045, SANS); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(d[0] || '', 0, -h / 2 + h * 0.14); font(ctx, 900, s * 0.13, SANS); ctx.fillStyle = '#111'; ctx.fillText(d[1] || '', 0, h * 0.12); ctx.restore(); title(cx, cy + h / 2 + s * 0.06, 'center'); break; }
    case 'da-clock': { const [hh, mm] = (tx.values || '11:40').split(':').map((x) => parseFloat(x) || 0); const cx = W / 2, cy = H * 0.42, r = s * 0.15; const spin = EASINGS.easeOut(clamp01(t / 1.2)); ctx.fillStyle = 'rgba(245,242,234,0.95)'; ctx.beginPath(); ctx.arc(cx, cy, r * e, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#111'; ctx.lineWidth = s * 0.006; ctx.stroke(); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r * 0.82, cy + Math.sin(a) * r * 0.82); ctx.lineTo(cx + Math.cos(a) * r * 0.92, cy + Math.sin(a) * r * 0.92); ctx.stroke(); } const ma = -Math.PI / 2 + (mm / 60) * Math.PI * 2 * spin + (1 - spin) * Math.PI * 6, ha = -Math.PI / 2 + ((hh % 12) / 12 + mm / 720) * Math.PI * 2 * spin; ctx.lineCap = 'round'; ctx.lineWidth = s * 0.012; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(ha) * r * 0.5, cy + Math.sin(ha) * r * 0.5); ctx.stroke(); ctx.lineWidth = s * 0.007; ctx.strokeStyle = RED; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(ma) * r * 0.78, cy + Math.sin(ma) * r * 0.78); ctx.stroke(); title(cx, cy + r + s * 0.07, 'center'); break; }
  }
  ctx.restore();
}

// ─── Notes & chats (6) ───────────────────────────────────────────
const NOTES = [
  ['no-post', 'Note · Social Post Card'], ['no-chat', 'Note · Chat Messages'], ['no-handwritten', 'Note · Handwritten Note'],
  ['no-sticky', 'Note · Sticky Note'], ['no-redacted', 'Note · Redacted Document'], ['no-letter', 'Note · Old Letter'],
] as const;
function drawNote(v: string, { ctx, W, H, inP, outP, t, tx }: D) {
  const s = Math.min(W, H), e = EASINGS.easeOut(inP), sc = EASINGS.back(inP);
  ctx.save(); ctx.globalAlpha = outP; ctx.textBaseline = 'top'; ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(0, 0, W, H);
  const cw = Math.min(W * 0.62, s * 1.1);
  switch (v) {
    case 'no-post': { const x = W / 2 - cw / 2, y = H * 0.25; ctx.translate(W / 2, H / 2); ctx.scale(sc, sc); ctx.translate(-W / 2, -H / 2); font(ctx, 500, s * 0.042, SANS); const lines = wrap(ctx, tx.text, cw - s * 0.1); const h = s * 0.2 + lines.length * s * 0.055; ctx.fillStyle = '#fff'; rr(ctx, x, y, cw, h, s * 0.025); ctx.fill(); ctx.fillStyle = '#7c5cff'; ctx.beginPath(); ctx.arc(x + s * 0.07, y + s * 0.07, s * 0.035, 0, Math.PI * 2); ctx.fill(); font(ctx, 800, s * 0.036, SANS); ctx.fillStyle = '#111'; ctx.fillText(tx.name, x + s * 0.12, y + s * 0.04); font(ctx, 400, s * 0.028, SANS); ctx.fillStyle = '#777'; ctx.fillText(tx.sub, x + s * 0.12, y + s * 0.085); font(ctx, 500, s * 0.042, SANS); ctx.fillStyle = '#111'; lines.forEach((l, i) => ctx.fillText(l, x + s * 0.05, y + s * 0.14 + i * s * 0.055)); break; }
    case 'no-chat': { const msgs = tx.text.split('|').map((m) => m.trim()).filter(Boolean).slice(0, 5); let y = H * 0.18; msgs.forEach((m, i) => { const p = EASINGS.back(clamp01((t - i * 0.7) / 0.35)); if (p <= 0) return; const me = i % 2 === 1; font(ctx, 500, s * 0.036, SANS); const lines = wrap(ctx, m, W * 0.45); const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + s * 0.06, h = lines.length * s * 0.048 + s * 0.04; const x = me ? W * 0.9 - w : W * 0.1; ctx.save(); ctx.translate(x + (me ? w : 0), y); ctx.scale(p, p); ctx.translate(-(x + (me ? w : 0)), -y); ctx.fillStyle = me ? '#2b6cff' : '#e9e9ee'; rr(ctx, x, y, w, h, s * 0.03); ctx.fill(); ctx.fillStyle = me ? '#fff' : '#111'; lines.forEach((l, k) => ctx.fillText(l, x + s * 0.03, y + s * 0.02 + k * s * 0.048)); ctx.restore(); y += h + s * 0.025; }); break; }
    case 'no-handwritten': { const x = W / 2 - cw / 2, y = H * 0.2; ctx.translate(W / 2, H / 2); ctx.rotate(-0.03); ctx.translate(-W / 2, -H / 2); ctx.fillStyle = '#fbf7ea'; ctx.fillRect(x, y, cw * e, H * 0.6); ctx.strokeStyle = 'rgba(70,110,200,0.25)'; ctx.lineWidth = 1; for (let k = 1; k < 9; k++) { ctx.beginPath(); ctx.moveTo(x, y + k * H * 0.066); ctx.lineTo(x + cw * e, y + k * H * 0.066); ctx.stroke(); } font(ctx, 400, s * 0.05, '"Segoe Script", "Bradley Hand", "Brush Script MT", cursive'); ctx.fillStyle = '#1c2a6b'; const chars = Math.floor(tx.text.length * clamp01((t - 0.3) / 2)); wrap(ctx, tx.text.slice(0, chars), cw - s * 0.1).forEach((l, i) => ctx.fillText(l, x + s * 0.05, y + s * 0.04 + i * H * 0.066)); break; }
    case 'no-sticky': { const w = s * 0.45, x = W / 2 - w / 2, y = H / 2 - w / 2; ctx.translate(W / 2, H / 2 - (1 - sc) * H * 0.3); ctx.rotate(0.04); ctx.translate(-W / 2, -H / 2); ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = s * 0.03; ctx.fillStyle = '#ffe873'; ctx.fillRect(x, y, w, w); ctx.shadowBlur = 0; font(ctx, 400, s * 0.045, '"Segoe Script", "Bradley Hand", cursive'); ctx.fillStyle = '#333'; wrap(ctx, tx.text, w - s * 0.06).slice(0, 6).forEach((l, i) => ctx.fillText(l, x + s * 0.03, y + s * 0.04 + i * s * 0.065)); break; }
    case 'no-redacted': { const x = W / 2 - cw / 2, y = H * 0.18; ctx.fillStyle = '#f1ead8'; ctx.fillRect(x, y, cw, H * 0.64 * e); font(ctx, 700, s * 0.034, MONO); ctx.fillStyle = '#26221b'; ctx.fillText(tx.name || 'TOP SECRET', x + s * 0.05, y + s * 0.04); font(ctx, 400, s * 0.03, MONO); const lines = wrap(ctx, tx.text, cw - s * 0.1); lines.slice(0, 8).forEach((l, i) => { const yy = y + s * 0.11 + i * s * 0.05; ctx.fillStyle = '#26221b'; ctx.fillText(l, x + s * 0.05, yy); if (i % 2 === 1) { const p = clamp01((t - 0.6 - i * 0.15) / 0.25); ctx.fillStyle = '#111'; ctx.fillRect(x + s * 0.05, yy - s * 0.003, ctx.measureText(l).width * 0.8 * p, s * 0.035); } }); break; }
    case 'no-letter': { const x = W / 2 - cw / 2, y = H * 0.14; ctx.fillStyle = '#efe2c4'; ctx.fillRect(x, y, cw, H * 0.72 * e); ctx.strokeStyle = 'rgba(120,80,40,0.25)'; ctx.lineWidth = s * 0.004; ctx.strokeRect(x + s * 0.015, y + s * 0.015, cw - s * 0.03, H * 0.72 * e - s * 0.03); font(ctx, 400, s * 0.04, '"Segoe Script", "Brush Script MT", cursive'); ctx.fillStyle = '#3b2a17'; ctx.fillText(tx.name || 'My dearest,', x + s * 0.06, y + s * 0.05); font(ctx, 400, s * 0.036, SERIF, true); const lines = wrap(ctx, tx.text, cw - s * 0.12); const n = Math.floor(lines.length * clamp01((t - 0.4) / 2)); lines.slice(0, Math.max(n, 0)).forEach((l, i) => ctx.fillText(l, x + s * 0.06, y + s * 0.13 + i * s * 0.052)); ctx.globalAlpha = outP * clamp01((t - 2.6) / 0.5); font(ctx, 400, s * 0.045, '"Segoe Script", cursive'); ctx.textAlign = 'right'; ctx.fillText(tx.sub || '— E.', x + cw - s * 0.06, y + H * 0.62); break; }
  }
  ctx.restore();
}

// ─── Location & time (6) ─────────────────────────────────────────
const PLACE = [
  ['pl-bar', 'Place · Location Bar'], ['pl-coords', 'Place · GPS Coordinates'], ['pl-date', 'Place · Big Date'],
  ['pl-day', 'Place · Day Counter'], ['pl-time', 'Place · Time Stamp'], ['pl-weather', 'Place · Weather Tag'],
] as const;
function drawPlace(v: string, { ctx, W, H, inP, outP, t, tx }: D) {
  const s = Math.min(W, H), e = EASINGS.easeOut(inP);
  ctx.save(); ctx.globalAlpha = outP; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  const x = W * 0.06, y = H * 0.84;
  switch (v) {
    case 'pl-bar': { ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(x + s * 0.02, y - s * 0.015, s * 0.018, Math.PI, 0); ctx.lineTo(x + s * 0.02, y + s * 0.025); ctx.closePath(); ctx.fill(); font(ctx, 800, s * 0.042, SANS); ctx.fillStyle = '#fff'; shadowText(ctx, s * 0.05); ctx.save(); ctx.beginPath(); ctx.rect(x + s * 0.05, y - s * 0.05, W * 0.6 * e, s * 0.1); ctx.clip(); ctx.fillText(tx.title.toUpperCase(), x + s * 0.06, y - s * 0.012); font(ctx, 500, s * 0.028, SANS); ctx.fillStyle = '#ddd'; ctx.fillText(tx.sub, x + s * 0.06, y + s * 0.03); ctx.restore(); break; }
    case 'pl-coords': { font(ctx, 700, s * 0.036, MONO); ctx.fillStyle = '#7dffb0'; shadowText(ctx, s * 0.04); const full = tx.sub || '51.5072° N, 0.1276° W'; ctx.fillText(full.slice(0, Math.floor(full.length * clamp01(t / 1.2))), x, y); font(ctx, 800, s * 0.045, SANS); ctx.fillStyle = '#fff'; ctx.globalAlpha = outP * clamp01((t - 1) / 0.4); ctx.fillText(tx.title.toUpperCase(), x, y - s * 0.06); break; }
    case 'pl-date': { const cx = W / 2; ctx.textAlign = 'center'; font(ctx, 900, s * 0.16, SERIF); ctx.fillStyle = '#fff'; shadowText(ctx, s * 0.08); ctx.globalAlpha = outP * e; ctx.fillText(tx.title, cx, H * 0.45 + (1 - e) * s * 0.05); font(ctx, 500, s * 0.035, SANS); ctx.fillStyle = ACCENT; ctx.globalAlpha = outP * clamp01((inP - 0.4) / 0.6); ctx.fillText(tx.sub.toUpperCase(), cx, H * 0.58); break; }
    case 'pl-day': { const n = parseInt(tx.title.replace(/\D/g, '')) || 1; const shown = Math.max(1, Math.round(n * EASINGS.easeOut(clamp01(t / 1)))); ctx.textAlign = 'center'; font(ctx, 900, s * 0.12, IMPACT); ctx.fillStyle = '#fff'; shadowText(ctx, s * 0.06); ctx.fillText(`DAY ${shown}`, W / 2, H * 0.45); font(ctx, 500, s * 0.035, SANS); ctx.fillStyle = '#ddd'; ctx.globalAlpha = outP * clamp01((t - 0.8) / 0.4); ctx.fillText(tx.sub, W / 2, H * 0.56); break; }
    case 'pl-time': { ctx.fillStyle = 'rgba(0,0,0,0.6)'; rr(ctx, x - s * 0.02, y - s * 0.05, s * 0.4 * e, s * 0.1, s * 0.01); ctx.fill(); font(ctx, 700, s * 0.045, MONO); ctx.fillStyle = '#fff'; ctx.fillText(tx.title, x, y - s * 0.002); ctx.fillStyle = RED; if (Math.floor(t * 2) % 2 === 0) { ctx.beginPath(); ctx.arc(x + s * 0.35, y, s * 0.012, 0, Math.PI * 2); ctx.fill(); } font(ctx, 500, s * 0.026, SANS); ctx.fillStyle = '#ccc'; ctx.fillText(tx.sub, x, y + s * 0.075); break; }
    case 'pl-weather': { const sc = EASINGS.back(inP); ctx.translate(W * 0.82, H * 0.16); ctx.scale(sc, sc); ctx.fillStyle = 'rgba(10,12,16,0.8)'; rr(ctx, -s * 0.13, -s * 0.07, s * 0.26, s * 0.14, s * 0.02); ctx.fill(); ctx.fillStyle = '#ffd84d'; ctx.beginPath(); ctx.arc(-s * 0.07, 0, s * 0.03, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = 'rgba(230,230,240,0.95)'; ctx.beginPath(); ctx.arc(-s * 0.05, s * 0.015, s * 0.02, 0, Math.PI * 2); ctx.arc(-s * 0.03, s * 0.005, s * 0.025, 0, Math.PI * 2); ctx.arc(-s * 0.01, s * 0.018, s * 0.018, 0, Math.PI * 2); ctx.fill(); font(ctx, 800, s * 0.045, SANS); ctx.fillStyle = '#fff'; ctx.fillText(tx.title, s * 0.01, -s * 0.012); font(ctx, 500, s * 0.024, SANS); ctx.fillStyle = '#bbb'; ctx.fillText(tx.sub, s * 0.01, s * 0.035); break; }
  }
  ctx.restore();
}

// ─── Catalogue ──────────────────────────────────────────────────
export const TEMPLATES2: TemplateDef[] = [
  ...LOWER.map((l): TemplateDef => ({ id: l.id, name: l.name, group: 'Lower Thirds', defaultDuration: 5,
    fields: [f('name', 'Name / heading', 'DR. ELENA MARSH'), f('title', 'Title / detail', 'Lead investigator, 1984')], draw: (a) => drawLower(l.v, a) })),
  ...TITLES.map(([id, name]): TemplateDef => ({ id, name, group: 'Titles', defaultDuration: 4, fullFrame: !['ti-corner', 'ti-bar', 'ti-boxed'].includes(id),
    fields: [f('title', 'Title', id === 'ti-bignum' ? '5 Mysteries' : 'The Last Signal'), f('sub', 'Subtitle', 'A true story')], draw: (a) => drawTitle(id, a) })),
  ...CALLOUTS.map(([id, name]): TemplateDef => ({ id, name, group: 'Callouts', defaultDuration: 4,
    fields: [f('label', 'Label', id === 'co-step' ? '1. Find the clue' : id === 'co-cross' ? 'FAKE' : id === 'co-check' ? 'CONFIRMED' : 'LOOK HERE'), f('x', 'X (0–1)', '0.5'), f('y', 'Y (0–1)', '0.45')], draw: (a) => drawCallout(id, a) })),
  ...SOCIAL.map(([id, name]): TemplateDef => ({ id, name, group: 'Social & CTA', defaultDuration: 4,
    fields: [f('text', 'Text', id === 'so-comment' ? 'What would you have done?' : id === 'so-follow' ? '@yourchannel' : id === 'so-bell' ? 'Turn on notifications' : id === 'so-poll' ? 'Guilty, Innocent' : id === 'so-rating' ? 'Rated by 2,000 viewers' : ''),
      f('sub', id === 'so-poll' ? 'Poll values (comma)' : id === 'so-rating' ? 'Stars (0–5)' : 'Extra', id === 'so-poll' ? '62, 38' : id === 'so-rating' ? '4.5' : '')], draw: (a) => drawSocial(id, a) })),
  ...DATA.map(([id, name]): TemplateDef => ({ id, name, group: 'Data & Info', defaultDuration: 5,
    fields: [f('title', 'Title', ({ 'da-bars': 'Cases per decade', 'da-donut': 'Never solved', 'da-progress': 'Search completed', 'da-stats': 'The case in numbers', 'da-compare': 'Then vs now', 'da-steps': 'How it happened', 'da-checklist': 'What we know', 'da-proscons': '', 'da-calendar': 'The night it happened', 'da-clock': 'Last sighting' } as Record<string, string>)[id] || ''),
      f('labels', id === 'da-proscons' ? 'Pros (comma)' : 'Labels (comma)', ({ 'da-bars': '1970s, 1980s, 1990s, 2000s', 'da-stats': 'Missing, Found, Unknown', 'da-compare': '1990, 2024', 'da-steps': 'The call, The search, The discovery', 'da-checklist': 'The car was found, The phone was off, No witnesses', 'da-proscons': 'Cheap, Fast, Simple' } as Record<string, string>)[id] || ''),
      f('values', id === 'da-proscons' ? 'Cons (comma)' : id === 'da-calendar' ? 'Date (MON DD)' : id === 'da-clock' ? 'Time (HH:MM)' : 'Values (comma)', ({ 'da-bars': '12, 19, 31, 24', 'da-donut': '68', 'da-progress': '85', 'da-stats': '312, 207, 105', 'da-compare': '40, 85', 'da-proscons': 'Risky, Loud, Expensive', 'da-calendar': 'NOV 03', 'da-clock': '11:40' } as Record<string, string>)[id] || '')],
    draw: (a) => drawData(id, a) })),
  ...NOTES.map(([id, name]): TemplateDef => ({ id, name, group: 'Notes & Chats', defaultDuration: 6, fullFrame: true,
    fields: [f('text', id === 'no-chat' ? 'Messages (separate with |)' : 'Text', id === 'no-chat' ? 'Where are you? | Almost there | The lights just went out… | Hello??' : 'The last message he ever sent said only: “Don’t open the door.”', true),
      f('name', 'Name / heading', id === 'no-redacted' ? 'TOP SECRET // EYES ONLY' : id === 'no-letter' ? 'My dearest Anna,' : 'Unknown Sender'), f('sub', 'Detail', id === 'no-letter' ? '— Thomas, 1916' : '@unknown · 2h')], draw: (a) => drawNote(id, a) })),
  ...PLACE.map(([id, name]): TemplateDef => ({ id, name, group: 'Location & Time', defaultDuration: 4, fullFrame: id === 'pl-date' || id === 'pl-day',
    fields: [f('title', 'Title', ({ 'pl-bar': 'Reykjavík, Iceland', 'pl-coords': 'Last known position', 'pl-date': '1969', 'pl-day': 'Day 12', 'pl-time': '03:17 AM', 'pl-weather': '-4°C' } as Record<string, string>)[id]),
      f('sub', 'Detail', ({ 'pl-bar': 'Winter, 1974', 'pl-coords': '64.1466° N, 21.9426° W', 'pl-date': 'The summer everything changed', 'pl-day': 'Still no trace', 'pl-time': 'Camera 2 · North gate', 'pl-weather': 'Heavy snow' } as Record<string, string>)[id])], draw: (a) => drawPlace(id, a) })),
];
