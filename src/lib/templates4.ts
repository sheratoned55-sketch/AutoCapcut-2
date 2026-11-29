// Documentary Pro templates — restrained, broadcast-style graphics: date
// slates, location lines, name supers, stat counters, quotes, chapter cards,
// archive stamps, source citations, redactions, routes, evidence tags…
// Every one follows the template LOOK (accent, fonts, colour treatment) and
// works with every template ANIMATION. Same renderer for preview and export.
// NOTE: helpers from ./templates are only used inside draw functions.
import type { TemplateDef, TemplateDrawArgs } from './templates';
import { font, wrap, rr, shadowText, EASINGS, clamp01, lerp, SANS, SERIF, MONO, ACCENT, RED } from './templates';

type D = TemplateDrawArgs;
type Ctx = D['ctx'];
const f = (key: string, label: string, def: string, multiline = false) => ({ key, label, def, multiline });
const eo = (x: number) => EASINGS.easeOut(clamp01(x));
const spacing = (ctx: Ctx, px: number) => { (ctx as any).letterSpacing = `${Math.round(px)}px`; };
const unspace = (ctx: Ctx) => { (ctx as any).letterSpacing = '0px'; };

/** Soft gradient scrim so white text reads on any picture. */
function scrim(ctx: Ctx, W: number, H: number, where: 'bottom' | 'left' | 'full' | 'top', a: number) {
  const g = where === 'bottom' ? ctx.createLinearGradient(0, H * 0.5, 0, H)
    : where === 'top' ? ctx.createLinearGradient(0, H * 0.45, 0, 0)
    : where === 'left' ? ctx.createLinearGradient(W * 0.6, 0, 0, 0)
    : null;
  if (!g) { ctx.fillStyle = `rgba(0,0,0,${a})`; ctx.fillRect(0, 0, W, H); return; }
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${a})`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}

function text(ctx: Ctx, s: string, x: number, y: number, px: number, opts: { fam?: string; weight?: number | string; color?: string; align?: CanvasTextAlign; italic?: boolean; track?: number; shadow?: boolean } = {}) {
  if (!s) return 0;
  ctx.save();
  font(ctx, opts.weight ?? 600, px, opts.fam ?? SANS, !!opts.italic);
  ctx.fillStyle = opts.color ?? '#fff'; ctx.textAlign = opts.align ?? 'left'; ctx.textBaseline = 'middle';
  if (opts.track) spacing(ctx, opts.track);
  if (opts.shadow !== false) shadowText(ctx, px);
  ctx.fillText(s, x, y);
  const w = ctx.measureText(s).width;
  unspace(ctx);
  ctx.restore();
  return w;
}

function countUp(value: string, k: number): string {
  const n = parseFloat(value.replace(/,/g, ''));
  if (!isFinite(n)) return value;
  const dec = (value.split('.')[1] || '').length;
  const v = n * k;
  const s = dec ? v.toFixed(dec) : Math.round(v).toString();
  return value.includes(',') || n >= 10000 ? Number(s).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }) : s;
}

function draw(id: string, a: D) {
  const { ctx, W, H, inP, outP, t, tx, dur } = a;
  const s = Math.min(W, H);
  const k = inP;
  ctx.save(); ctx.globalAlpha = outP;
  switch (id) {
    case 'doc-date-slate': {
      scrim(ctx, W, H, 'left', 0.55 * k);
      const x = W * 0.08, y = H * 0.5;
      ctx.fillStyle = ACCENT; ctx.fillRect(x, y - s * 0.13, Math.max(2, s * 0.004), s * 0.26 * eo(k * 1.4));
      ctx.globalAlpha = outP * eo(k * 1.2);
      text(ctx, tx.date, x + s * 0.04, y - s * 0.035, s * 0.13, { fam: SERIF, weight: 700, track: s * 0.004 });
      ctx.globalAlpha = outP * eo((k - 0.35) * 1.6);
      text(ctx, tx.caption.toUpperCase(), x + s * 0.045, y + s * 0.075, s * 0.03, { weight: 600, color: '#e8e4da', track: s * 0.006 });
      break;
    }
    case 'doc-location': {
      scrim(ctx, W, H, 'bottom', 0.5 * k);
      const x = W * 0.07, y = H * 0.83;
      // pin glyph
      ctx.save(); ctx.translate(x, y - s * 0.012); ctx.scale(eo(k * 1.5), eo(k * 1.5));
      ctx.fillStyle = ACCENT; ctx.beginPath(); ctx.arc(0, -s * 0.012, s * 0.014, Math.PI, 0); ctx.lineTo(0, s * 0.016); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(0, -s * 0.012, s * 0.005, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      const reveal = eo(k * 1.2);
      ctx.save(); ctx.beginPath(); ctx.rect(x + s * 0.03, 0, W * 0.8 * reveal, H); ctx.clip();
      const w = text(ctx, tx.place.toUpperCase(), x + s * 0.035, y - s * 0.012, s * 0.045, { weight: 700, track: s * 0.006 });
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(x + s * 0.035, y + s * 0.022, Math.max(w, s * 0.2), 1.5);
      text(ctx, tx.detail, x + s * 0.035, y + s * 0.05, s * 0.028, { weight: 400, color: '#d9d6cf', track: s * 0.003 });
      ctx.restore();
      break;
    }
    case 'doc-name-title': {
      const x = W * 0.07, y = H * 0.78;
      scrim(ctx, W, H, 'bottom', 0.45 * k);
      const bar = eo(k * 1.3);
      ctx.fillStyle = ACCENT; ctx.fillRect(x, y - s * 0.045, Math.max(2, s * 0.005), s * 0.105 * bar);
      ctx.save(); ctx.beginPath(); ctx.rect(x + s * 0.01, 0, W, H); ctx.clip();
      const off = (1 - eo(k * 1.1)) * -s * 0.15;
      text(ctx, tx.name, x + s * 0.03 + off, y - s * 0.012, s * 0.055, { fam: SERIF, weight: 700 });
      ctx.globalAlpha = outP * eo((k - 0.3) * 1.5);
      text(ctx, tx.role.toUpperCase(), x + s * 0.032 + off * 0.6, y + s * 0.042, s * 0.026, { weight: 600, color: ACCENT, track: s * 0.005 });
      ctx.restore();
      break;
    }
    case 'doc-stat': {
      scrim(ctx, W, H, 'full', 0.45 * k);
      const cx = W / 2, cy = H * 0.47;
      const ramp = eo(clamp01(t / Math.min(1.6, dur * 0.5)));
      const val = `${tx.prefix}${countUp(tx.value, ramp)}${tx.suffix}`;
      ctx.globalAlpha = outP * eo(k * 1.5);
      text(ctx, val, cx, cy, s * 0.17, { fam: SERIF, weight: 700, align: 'center' });
      ctx.fillStyle = ACCENT; const lw = s * 0.22 * eo((k - 0.2) * 1.5); ctx.fillRect(cx - lw / 2, cy + s * 0.1, lw, Math.max(2, s * 0.004));
      ctx.globalAlpha = outP * eo((k - 0.4) * 1.6);
      text(ctx, tx.label.toUpperCase(), cx, cy + s * 0.15, s * 0.032, { weight: 600, align: 'center', color: '#e8e4da', track: s * 0.008 });
      break;
    }
    case 'doc-quote': {
      scrim(ctx, W, H, 'full', 0.62 * k);
      const mw = W * 0.7, x = W / 2;
      ctx.globalAlpha = outP * 0.9 * eo(k * 1.3);
      text(ctx, '“', x, H * 0.25, s * 0.22, { fam: SERIF, weight: 700, color: ACCENT, align: 'center', shadow: false });
      ctx.globalAlpha = outP * eo((k - 0.15) * 1.4);
      font(ctx, 400, s * 0.052, SERIF, true);
      const lines = wrap(ctx, tx.quote, mw).slice(0, 5);
      const lh = s * 0.072, y0 = H * 0.46 - ((lines.length - 1) * lh) / 2;
      lines.forEach((l, i) => text(ctx, l, x, y0 + i * lh + (1 - eo(k - i * 0.08)) * s * 0.02, s * 0.052, { fam: SERIF, weight: 400, italic: true, align: 'center' }));
      ctx.globalAlpha = outP * eo((k - 0.5) * 2);
      text(ctx, tx.who, x, y0 + lines.length * lh + s * 0.03, s * 0.03, { weight: 600, align: 'center', color: '#cfcac0', track: s * 0.004 });
      break;
    }
    case 'doc-question': {
      scrim(ctx, W, H, 'full', 0.55 * k);
      font(ctx, 600, s * 0.068, SERIF);
      const lines = wrap(ctx, tx.question, W * 0.72).slice(0, 3);
      const lh = s * 0.09, y0 = H / 2 - ((lines.length - 1) * lh) / 2;
      lines.forEach((l, i) => { ctx.globalAlpha = outP * eo((k - i * 0.15) * 1.5); text(ctx, l, W / 2, y0 + i * lh, s * 0.068, { fam: SERIF, weight: 600, align: 'center' }); });
      const uw = s * 0.3 * eo((k - 0.4) * 1.6);
      ctx.globalAlpha = outP; ctx.fillStyle = ACCENT; ctx.fillRect(W / 2 - uw / 2, y0 + lines.length * lh - s * 0.02, uw, Math.max(2, s * 0.004));
      break;
    }
    case 'doc-keyword': {
      scrim(ctx, W, H, 'full', 0.4 * k);
      const cy = H / 2;
      const track = lerp(s * 0.05, s * 0.018, eo(k));
      ctx.globalAlpha = outP * eo(k * 1.4);
      font(ctx, 700, s * 0.1, SERIF); spacing(ctx, track);
      const w = ctx.measureText(tx.word.toUpperCase()).width; unspace(ctx);
      text(ctx, tx.word.toUpperCase(), W / 2, cy, s * 0.1, { fam: SERIF, weight: 700, align: 'center', track });
      const gap = s * 0.04, ll = s * 0.12 * eo((k - 0.25) * 1.6);
      ctx.fillStyle = ACCENT;
      ctx.fillRect(W / 2 - w / 2 - gap - ll, cy - 1, ll, Math.max(2, s * 0.003));
      ctx.fillRect(W / 2 + w / 2 + gap, cy - 1, ll, Math.max(2, s * 0.003));
      ctx.globalAlpha = outP * eo((k - 0.45) * 1.8);
      text(ctx, tx.sub, W / 2, cy + s * 0.09, s * 0.03, { weight: 400, align: 'center', color: '#dcd7cc', track: s * 0.004 });
      break;
    }
    case 'doc-chapter': {
      ctx.globalAlpha = outP * Math.min(1, k * 1.3) * 0.88; ctx.fillStyle = '#060708'; ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = outP * eo((k - 0.1) * 1.4);
      text(ctx, tx.num.toUpperCase(), W / 2, H * 0.42, s * 0.032, { weight: 600, align: 'center', color: ACCENT, track: s * 0.014 });
      text(ctx, tx.title, W / 2, H * 0.52, s * 0.085, { fam: SERIF, weight: 700, align: 'center' });
      const lw = s * 0.08 * eo((k - 0.35) * 1.5);
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(W / 2 - lw, H * 0.6, lw * 2, 1.5);
      break;
    }
    case 'doc-archive-stamp': {
      const x = W * 0.94, y = H * 0.1;
      ctx.globalAlpha = outP * eo(k * 1.3);
      font(ctx, 700, s * 0.026, MONO);
      spacing(ctx, s * 0.004);
      const label = `${tx.label.toUpperCase()}${tx.year ? '  ·  ' + tx.year : ''}`;
      const w = ctx.measureText(label).width; unspace(ctx);
      const pad = s * 0.018;
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = Math.max(1.5, s * 0.002);
      ctx.strokeRect(x - w - pad * 2, y - s * 0.028, w + pad * 2, s * 0.056);
      ctx.fillStyle = ACCENT; ctx.beginPath(); ctx.arc(x - w - pad * 2 + pad * 0.7, y, s * 0.006 * (0.6 + 0.4 * Math.abs(Math.sin(t * 3))), 0, Math.PI * 2); ctx.fill();
      text(ctx, label, x - pad, y, s * 0.026, { fam: MONO, weight: 700, align: 'right', track: s * 0.004, shadow: false });
      break;
    }
    case 'doc-source': {
      const x = W * 0.95, y = H * 0.93;
      ctx.globalAlpha = outP * 0.85 * eo(k * 1.4);
      font(ctx, 400, s * 0.022, SANS);
      const w = ctx.measureText(tx.source).width;
      ctx.fillStyle = 'rgba(0,0,0,0.45)'; rr(ctx, x - w - s * 0.03, y - s * 0.02, w + s * 0.03, s * 0.04, s * 0.006); ctx.fill();
      text(ctx, tx.source, x - s * 0.015, y, s * 0.022, { weight: 400, align: 'right', color: '#ece8df', shadow: false });
      break;
    }
    case 'doc-redacted': {
      scrim(ctx, W, H, 'full', 0.5 * k);
      const pw = Math.min(W * 0.5, s * 0.8), phh = s * 0.62, x = W / 2 - pw / 2, y = H / 2 - phh / 2 + (1 - eo(k)) * s * 0.06;
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = s * 0.04;
      ctx.fillStyle = '#efe9dc'; ctx.fillRect(x, y, pw, phh); ctx.restore();
      text(ctx, tx.head.toUpperCase(), x + s * 0.04, y + s * 0.06, s * 0.032, { fam: MONO, weight: 700, color: '#1c1a16', track: s * 0.003, shadow: false });
      ctx.fillStyle = '#1c1a16'; ctx.fillRect(x + s * 0.04, y + s * 0.09, pw - s * 0.08, 1.5);
      font(ctx, 400, s * 0.024, MONO);
      const lines = wrap(ctx, tx.body, pw - s * 0.08).slice(0, 9);
      lines.forEach((l, i) => {
        const ly = y + s * 0.135 + i * s * 0.042;
        text(ctx, l, x + s * 0.04, ly, s * 0.024, { fam: MONO, weight: 400, color: '#2a2620', shadow: false });
        if (i % 3 !== 0) {
          const rk = eo((t - 0.6 - i * 0.18) / 0.35);
          font(ctx, 400, s * 0.024, MONO);
          const lw2 = ctx.measureText(l).width;
          const a0 = lw2 * ((i * 37) % 40) / 100, a1 = Math.min(lw2, a0 + lw2 * 0.55);
          ctx.fillStyle = '#0d0d0d'; ctx.fillRect(x + s * 0.04 + a0, ly - s * 0.015, (a1 - a0) * rk, s * 0.03);
        }
      });
      ctx.save(); ctx.translate(x + pw - s * 0.12, y + phh - s * 0.09); ctx.rotate(-0.18);
      ctx.globalAlpha = outP * eo((t - 1.2) / 0.3) * 0.85; ctx.strokeStyle = RED; ctx.lineWidth = s * 0.005;
      ctx.strokeRect(-s * 0.1, -s * 0.03, s * 0.2, s * 0.06);
      text(ctx, tx.stamp.toUpperCase(), 0, 0, s * 0.03, { fam: MONO, weight: 700, color: RED, align: 'center', shadow: false });
      ctx.restore();
      break;
    }
    case 'doc-timeline-bar': {
      scrim(ctx, W, H, 'bottom', 0.6 * k);
      const years = tx.years.split(/[,;]\s*/).filter(Boolean).slice(0, 7);
      const active = Math.max(1, Math.min(years.length, parseInt(tx.active) || years.length));
      const x0 = W * 0.1, x1 = W * 0.9, y = H * 0.8;
      const lk = eo(k * 1.2);
      ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.fillRect(x0, y - 1, (x1 - x0) * lk, 2);
      const step = years.length > 1 ? (x1 - x0) / (years.length - 1) : 0;
      const mk = eo(clamp01((t - 0.4) / 1.2));
      const markX = x0 + step * (active - 1) * mk;
      ctx.fillStyle = ACCENT; ctx.fillRect(x0, y - 1.5, markX - x0, 3);
      years.forEach((yr, i) => {
        const xx = x0 + step * i;
        const on = xx <= markX + 1;
        ctx.globalAlpha = outP * eo((k - i * 0.06) * 1.5);
        ctx.fillStyle = on ? ACCENT : '#bbb'; ctx.beginPath(); ctx.arc(xx, y, s * (i === active - 1 ? 0.011 : 0.006), 0, Math.PI * 2); ctx.fill();
        text(ctx, yr, xx, y - s * 0.04, s * (i === active - 1 ? 0.036 : 0.026), { fam: SERIF, weight: i === active - 1 ? 700 : 400, align: 'center', color: on ? '#fff' : '#bbb' });
      });
      ctx.globalAlpha = outP * eo(k);
      text(ctx, tx.title.toUpperCase(), x0, y + s * 0.05, s * 0.024, { weight: 600, color: '#ddd', track: s * 0.006 });
      break;
    }
    case 'doc-map-route': {
      scrim(ctx, W, H, 'full', 0.35 * k);
      const ax = W * 0.28, ay = H * 0.62, bx = W * 0.72, by = H * 0.38;
      const cxp = (ax + bx) / 2, cyp = Math.min(ay, by) - s * 0.15;
      const rk = eo(clamp01((t - 0.3) / 1.6));
      ctx.save(); ctx.strokeStyle = ACCENT; ctx.lineWidth = Math.max(2, s * 0.005); ctx.setLineDash([s * 0.018, s * 0.012]);
      ctx.beginPath();
      const N = 40;
      for (let i = 0; i <= N * rk; i++) { const u = i / N; const x = (1 - u) * (1 - u) * ax + 2 * (1 - u) * u * cxp + u * u * bx; const y = (1 - u) * (1 - u) * ay + 2 * (1 - u) * u * cyp + u * u * by; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
      ctx.stroke(); ctx.restore();
      const dot = (x: number, y: number, show: number, label: string, alignR: boolean) => {
        ctx.globalAlpha = outP * show;
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, s * 0.012, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = ACCENT; ctx.beginPath(); ctx.arc(x, y, s * 0.007, 0, Math.PI * 2); ctx.fill();
        text(ctx, label.toUpperCase(), x + (alignR ? -s * 0.025 : s * 0.025), y, s * 0.032, { weight: 700, align: alignR ? 'right' : 'left', track: s * 0.004 });
      };
      dot(ax, ay, eo(k * 1.5), tx.from, true);
      dot(bx, by, eo((t - 1.6) / 0.4), tx.to, false);
      break;
    }
    case 'doc-evidence-tag': {
      const x = W * 0.73, y = H * 0.3;
      ctx.save(); ctx.translate(x, y + (1 - eo(k)) * -s * 0.1); ctx.rotate(0.06 + Math.sin(t * 1.4) * 0.01);
      ctx.strokeStyle = 'rgba(240,235,220,0.9)'; ctx.lineWidth = Math.max(1, s * 0.002);
      ctx.beginPath(); ctx.moveTo(-s * 0.1, -s * 0.08); ctx.quadraticCurveTo(-s * 0.2, -s * 0.2, -s * 0.28, -s * 0.12); ctx.stroke();
      const tw = s * 0.26, th = s * 0.14;
      ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = s * 0.03;
      ctx.fillStyle = '#f1e6c8';
      ctx.beginPath(); ctx.moveTo(-tw / 2 + s * 0.03, -th / 2); ctx.lineTo(tw / 2, -th / 2); ctx.lineTo(tw / 2, th / 2); ctx.lineTo(-tw / 2 + s * 0.03, th / 2); ctx.lineTo(-tw / 2, 0); ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#5b4a2a'; ctx.beginPath(); ctx.arc(-tw / 2 + s * 0.03, 0, s * 0.008, 0, Math.PI * 2); ctx.fill();
      text(ctx, tx.tag.toUpperCase(), -tw / 2 + s * 0.06, -th * 0.18, s * 0.034, { fam: MONO, weight: 700, color: RED, shadow: false });
      text(ctx, tx.note, -tw / 2 + s * 0.06, th * 0.22, s * 0.024, { fam: MONO, weight: 400, color: '#2b2416', shadow: false });
      ctx.restore();
      break;
    }
    case 'doc-then-now': {
      scrim(ctx, W, H, 'bottom', 0.55 * k);
      const y = H * 0.8;
      const col = (x: number, lab: string, val: string, d: number) => {
        ctx.globalAlpha = outP * eo((k - d) * 1.5);
        text(ctx, lab.toUpperCase(), x, y - s * 0.05, s * 0.024, { weight: 600, align: 'center', color: '#cfcac0', track: s * 0.008 });
        text(ctx, val, x, y + s * 0.01, s * 0.07, { fam: SERIF, weight: 700, align: 'center' });
      };
      col(W * 0.35, 'Then', tx.then, 0); col(W * 0.65, 'Now', tx.now, 0.25);
      ctx.globalAlpha = outP * eo((k - 0.15) * 1.5); ctx.fillStyle = ACCENT; ctx.fillRect(W / 2 - 1, y - s * 0.07, 2, s * 0.11);
      break;
    }
    case 'doc-highlight': {
      scrim(ctx, W, H, 'full', 0.5 * k);
      font(ctx, 600, s * 0.055, SERIF);
      const lines = wrap(ctx, tx.text, W * 0.72).slice(0, 4);
      const lh = s * 0.08, y0 = H / 2 - ((lines.length - 1) * lh) / 2;
      const mark = tx.highlight.trim().toLowerCase();
      lines.forEach((l, i) => {
        const y = y0 + i * lh;
        ctx.globalAlpha = outP * eo((k - i * 0.1) * 1.5);
        font(ctx, 600, s * 0.055, SERIF); ctx.textAlign = 'left';
        const lw = ctx.measureText(l).width, x0 = W / 2 - lw / 2;
        const idx = mark ? l.toLowerCase().indexOf(mark) : -1;
        if (idx >= 0) {
          const bx = x0 + ctx.measureText(l.slice(0, idx)).width, bw = ctx.measureText(l.slice(idx, idx + mark.length)).width;
          const hk = eo((t - 0.7) / 0.5);
          ctx.fillStyle = ACCENT; ctx.globalAlpha = outP * 0.85; ctx.fillRect(bx - s * 0.006, y - s * 0.035, (bw + s * 0.012) * hk, s * 0.07);
          ctx.globalAlpha = outP;
        }
        text(ctx, l, x0, y, s * 0.055, { fam: SERIF, weight: 600 });
      });
      break;
    }
    case 'doc-letterbox-title': {
      const bh = H * 0.12 * eo(k * 1.2);
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, bh); ctx.fillRect(0, H - bh, W, bh);
      ctx.globalAlpha = outP * eo((k - 0.3) * 1.6);
      text(ctx, tx.title.toUpperCase(), W / 2, H / 2 - s * 0.01, s * 0.06, { fam: SERIF, weight: 400, align: 'center', track: lerp(s * 0.03, s * 0.014, eo(k)) });
      ctx.globalAlpha = outP * eo((k - 0.55) * 2);
      text(ctx, tx.sub, W / 2, H / 2 + s * 0.06, s * 0.028, { weight: 400, align: 'center', color: '#dcd7cc', track: s * 0.006 });
      break;
    }
    case 'doc-clock': {
      const x = W * 0.84, y = H * 0.24, r = s * 0.075;
      ctx.globalAlpha = outP * eo(k * 1.4);
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.beginPath(); ctx.arc(x, y, r * 1.12, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1.5, s * 0.003); ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 12; i++) { const an = (i / 12) * Math.PI * 2; ctx.fillStyle = '#fff'; ctx.fillRect(x + Math.cos(an) * r * 0.84 - 1, y + Math.sin(an) * r * 0.84 - 1, 2, 2); }
      const m = (tx.time.match(/(\d{1,2})[:.](\d{2})/) || [0, '9', '41']) as any;
      const hh = (parseInt(m[1]) % 12) + parseInt(m[2]) / 60, mm = parseInt(m[2]);
      const spin = 1 - eo(clamp01(t / 1.2));
      const hand = (ang: number, len: number, w: number, c: string) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.sin(ang) * len, y - Math.cos(ang) * len); ctx.stroke(); };
      hand((hh / 12) * Math.PI * 2 - spin * 2, r * 0.5, Math.max(2, s * 0.005), '#fff');
      hand((mm / 60) * Math.PI * 2 - spin * 12, r * 0.78, Math.max(1.5, s * 0.003), ACCENT);
      text(ctx, tx.time, x, y + r * 1.45, s * 0.036, { fam: MONO, weight: 700, align: 'center' });
      text(ctx, tx.label.toUpperCase(), x, y + r * 1.85, s * 0.022, { weight: 600, align: 'center', color: '#ddd', track: s * 0.005 });
      break;
    }
    case 'doc-memorial': {
      ctx.globalAlpha = outP * Math.min(1, k * 1.2) * 0.8; ctx.fillStyle = '#050505'; ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = outP * eo((k - 0.2) * 1.3);
      text(ctx, tx.top.toUpperCase(), W / 2, H * 0.4, s * 0.026, { weight: 400, align: 'center', color: '#bdb8ad', track: s * 0.012 });
      text(ctx, tx.name, W / 2, H * 0.5, s * 0.075, { fam: SERIF, weight: 400, align: 'center' });
      text(ctx, tx.dates, W / 2, H * 0.59, s * 0.032, { fam: SERIF, weight: 400, align: 'center', color: '#d8d2c4', track: s * 0.006 });
      break;
    }
    case 'doc-compare-stat': {
      scrim(ctx, W, H, 'full', 0.5 * k);
      const ramp = eo(clamp01((t - 0.2) / 1.4));
      const col = (x: number, v: string, lab: string, d: number) => {
        ctx.globalAlpha = outP * eo((k - d) * 1.5);
        text(ctx, countUp(v, ramp), x, H * 0.47, s * 0.12, { fam: SERIF, weight: 700, align: 'center' });
        text(ctx, lab.toUpperCase(), x, H * 0.58, s * 0.026, { weight: 600, align: 'center', color: '#d8d2c4', track: s * 0.006 });
      };
      col(W * 0.3, tx.a, tx.alabel, 0); col(W * 0.7, tx.b, tx.blabel, 0.2);
      ctx.globalAlpha = outP * eo((k - 0.1) * 1.5);
      text(ctx, 'vs', W / 2, H * 0.47, s * 0.04, { fam: SERIF, weight: 400, italic: true, align: 'center', color: ACCENT });
      break;
    }
    case 'doc-witness': {
      scrim(ctx, W, H, 'bottom', 0.7 * k);
      const x = W * 0.08, y = H * 0.66;
      ctx.globalAlpha = outP * eo(k * 1.4);
      text(ctx, tx.head.toUpperCase(), x, y, s * 0.024, { fam: MONO, weight: 700, color: ACCENT, track: s * 0.006 });
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(x, y + s * 0.025, W * 0.3 * eo(k), 1.5);
      const full = `“${tx.text}”`;
      const n = Math.floor(full.length * clamp01((t - 0.3) / Math.max(1, Math.min(dur - 1, full.length * 0.045))));
      font(ctx, 400, s * 0.04, SERIF, true);
      const lines = wrap(ctx, full.slice(0, n), W * 0.8).slice(0, 3);
      lines.forEach((l, i) => text(ctx, l, x, y + s * 0.08 + i * s * 0.055, s * 0.04, { fam: SERIF, weight: 400, italic: true }));
      ctx.globalAlpha = outP * eo((t - 1.5) / 0.5);
      text(ctx, '— ' + tx.who, x, y + s * 0.08 + Math.max(1, lines.length) * s * 0.055 + s * 0.01, s * 0.026, { weight: 600, color: '#cfcac0' });
      break;
    }
    case 'doc-chyron': {
      const y = H * 0.84, h = s * 0.075;
      const w = W * 0.84 * eo(k * 1.2), x = W * 0.08;
      ctx.fillStyle = 'rgba(12,14,18,0.88)'; ctx.fillRect(x, y, w, h);
      ctx.fillStyle = ACCENT; ctx.fillRect(x, y, Math.min(w, s * 0.2), h);
      ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
      text(ctx, tx.category.toUpperCase(), x + s * 0.1, y + h / 2, s * 0.026, { weight: 800, align: 'center', color: '#111', track: s * 0.004, shadow: false });
      ctx.globalAlpha = outP * eo((k - 0.35) * 1.6);
      text(ctx, tx.text, x + s * 0.23, y + h / 2, s * 0.032, { weight: 600, shadow: false });
      ctx.restore();
      break;
    }
    case 'doc-photo-credit': {
      const x = W * 0.04, y = H * 0.5;
      ctx.globalAlpha = outP * 0.9 * eo(k * 1.4);
      ctx.save(); ctx.translate(x, y); ctx.rotate(-Math.PI / 2);
      text(ctx, tx.credit.toUpperCase(), 0, 0, s * 0.02, { weight: 600, align: 'center', color: '#eee', track: s * 0.006 });
      ctx.restore();
      break;
    }
    case 'doc-end-credits': {
      ctx.fillStyle = `rgba(0,0,0,${0.85 * Math.min(1, k * 1.3)})`; ctx.fillRect(0, 0, W, H);
      const lines = tx.lines.split('\n').filter(Boolean);
      const lh = s * 0.06;
      const totalH = (lines.length + 3) * lh;
      const y0 = H + s * 0.02 - (H + totalH) * clamp01(t / Math.max(2, dur));
      text(ctx, tx.title, W / 2, y0, s * 0.06, { fam: SERIF, weight: 700, align: 'center' });
      lines.forEach((l, i) => {
        const [role, name] = l.split(/\s*[—:-]\s*/);
        if (name) {
          text(ctx, role.toUpperCase(), W / 2 - s * 0.02, y0 + (i + 2) * lh, s * 0.024, { weight: 600, align: 'right', color: '#bdb8ad', track: s * 0.004 });
          text(ctx, name, W / 2 + s * 0.02, y0 + (i + 2) * lh, s * 0.032, { fam: SERIF, weight: 400, align: 'left' });
        } else text(ctx, l, W / 2, y0 + (i + 2) * lh, s * 0.03, { fam: SERIF, weight: 400, align: 'center' });
      });
      break;
    }
  }
  ctx.restore();
}

const P = (id: string, name: string, dur: number, fields: TemplateDef['fields'], fullFrame = false): TemplateDef => ({
  id, name, group: 'Documentary Pro', defaultDuration: dur, fields, fullFrame, draw: (a: D) => draw(id, a),
});

export const TEMPLATES4: TemplateDef[] = [
  P('doc-date-slate', 'Date Slate', 4, [f('date', 'Date / year', '1952'), f('caption', 'Caption', 'The year everything changed')]),
  P('doc-location', 'Location Line', 4, [f('place', 'Place', 'Cairo, Egypt'), f('detail', 'Detail', '30.04° N, 31.23° E')]),
  P('doc-name-title', 'Name Super', 4.5, [f('name', 'Name', 'Eleanor Wright'), f('role', 'Role', 'Lead investigator')]),
  P('doc-stat', 'Big Stat', 4.5, [f('value', 'Number', '2,400'), f('prefix', 'Before', ''), f('suffix', 'After', ''), f('label', 'Label', 'people were never found')], true),
  P('doc-quote', 'Quote', 6, [f('quote', 'Quote', 'We knew something was wrong the moment the radio went silent.', true), f('who', 'Who', '— Radio operator, 1952')], true),
  P('doc-question', 'Question', 4, [f('question', 'Question', 'So where did the ship go?', true)], true),
  P('doc-keyword', 'Key Word', 3.5, [f('word', 'Word', 'Vanished'), f('sub', 'Line below', 'without a single trace')], true),
  P('doc-chapter', 'Chapter Card', 4, [f('num', 'Part', 'Part II'), f('title', 'Title', 'The Search')], true),
  P('doc-archive-stamp', 'Archive Stamp', 5, [f('label', 'Label', 'Archive footage'), f('year', 'Year', '1952')]),
  P('doc-source', 'Source Credit', 5, [f('source', 'Source', 'Source: National Archives')]),
  P('doc-redacted', 'Redacted File', 6, [f('head', 'Heading', 'Classified report'), f('body', 'Text', 'On the night of the 14th the crew reported an unknown signal. Coast guard units were dispatched at 02:10. No wreckage was recovered. The file was sealed for fifty years by order of the ministry.', true), f('stamp', 'Stamp', 'Classified')], true),
  P('doc-timeline-bar', 'Timeline Bar', 5.5, [f('title', 'Title', 'The case file'), f('years', 'Years (comma separated)', '1939, 1945, 1952, 1961, 1989'), f('active', 'Highlight #', '3')]),
  P('doc-map-route', 'Map Route', 5, [f('from', 'From', 'Southampton'), f('to', 'To', 'New York')], true),
  P('doc-evidence-tag', 'Evidence Tag', 4.5, [f('tag', 'Tag', 'Exhibit A'), f('note', 'Note', 'Found 14 Mar 1952')]),
  P('doc-then-now', 'Then & Now', 4.5, [f('then', 'Then', '1952'), f('now', 'Now', '2024')]),
  P('doc-highlight', 'Highlighted Line', 5, [f('text', 'Sentence', 'Nobody ever explained the missing nine minutes.', true), f('highlight', 'Words to highlight', 'missing nine minutes')], true),
  P('doc-letterbox-title', 'Cinematic Title', 5, [f('title', 'Title', 'The Last Voyage'), f('sub', 'Subtitle', 'A documentary in three parts')], true),
  P('doc-clock', 'Time Stamp Clock', 4, [f('time', 'Time', '02:10'), f('label', 'Label', 'Last radio contact')]),
  P('doc-memorial', 'In Memory', 5, [f('top', 'Top line', 'In memory of'), f('name', 'Name', 'The 43 crew members'), f('dates', 'Dates', '1952 — lost at sea')], true),
  P('doc-compare-stat', 'Compare Numbers', 5, [f('a', 'Number A', '43'), f('alabel', 'Label A', 'on board'), f('b', 'Number B', '0'), f('blabel', 'Label B', 'survivors')], true),
  P('doc-witness', 'Witness Statement', 6, [f('head', 'Heading', 'Witness statement'), f('text', 'Statement', 'I saw a light on the water, then nothing at all.', true), f('who', 'Who', 'Fisherman, aged 61')]),
  P('doc-chyron', 'News Chyron', 5, [f('category', 'Category', 'Investigation'), f('text', 'Text', 'New documents reopen the 1952 case')]),
  P('doc-photo-credit', 'Photo Credit', 5, [f('credit', 'Credit', 'Photo · Library of Congress · 1952')]),
  P('doc-end-credits', 'End Credits', 8, [f('title', 'Title', 'The Last Voyage'), f('lines', 'Lines (Role — Name)', 'Narration — Your Name\nResearch — Your Team\nArchive — National Archives\nMusic — Your Library', true)], true),
];
