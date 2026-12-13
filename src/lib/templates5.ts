// Explorer templates — the graphic language of modern YouTube documentaries
// (wildlife, expeditions, prehistoric life, extreme places): heavy white caps
// with one orange key word, target rings that lock onto a subject, radar
// pulses, a magnifying loupe, a danger meter, a heartbeat line, a blueprint
// grid. Every one follows the template LOOK and works with every ANIMATION.
// NOTE: helpers from ./templates are only used inside draw functions.
import type { TemplateDef, TemplateDrawArgs } from './templates';
import type { DrawSource } from './render';
import { font, shadowText, EASINGS, clamp01, SANS, IMPACT, MONO, ACCENT, RED } from './templates';

type D = TemplateDrawArgs;
type Ctx = D['ctx'];
const f = (key: string, label: string, def: string, multiline = false) => ({ key, label, def, multiline });
const eo = (x: number) => EASINGS.easeOut(clamp01(x));
const back = (x: number) => EASINGS.back(clamp01(x));
const num = (v: string, d: number) => { const n = parseFloat(v); return isFinite(n) ? n : d; };

function caps(ctx: Ctx, s: string, x: number, y: number, px: number, color: string, align: CanvasTextAlign = 'left', weight: number | string = 900, fam = IMPACT) {
  if (!s) return 0;
  ctx.save();
  font(ctx, weight, px, fam);
  ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillStyle = color;
  shadowText(ctx, px);
  ctx.fillText(s, x, y);
  const w = ctx.measureText(s).width;
  ctx.restore();
  return w;
}

/** A line of heavy caps where the words in `hi` are drawn in the accent colour; centred on x. */
function keyLine(ctx: Ctx, text: string, hi: string, x: number, y: number, px: number) {
  const words = text.toUpperCase().split(/\s+/).filter(Boolean);
  const mark = new Set(hi.toUpperCase().split(/\s+/).filter(Boolean));
  font(ctx, 900, px, IMPACT);
  const sp = ctx.measureText(' ').width;
  const ws = words.map((w) => ctx.measureText(w).width);
  const total = ws.reduce((a, b) => a + b, 0) + sp * Math.max(0, words.length - 1);
  let cx = x - total / 2;
  words.forEach((w, i) => {
    caps(ctx, w, cx, y, px, mark.has(w.replace(/[^\p{L}\p{N}]/gu, '')) || mark.has(w) ? ACCENT : '#ffffff');
    cx += ws[i] + sp;
  });
  return total;
}

function srcSize(s: DrawSource): [number, number] {
  const a = s as any;
  return [a.videoWidth || a.naturalWidth || a.width || 1, a.videoHeight || a.naturalHeight || a.height || 1];
}

/** Draw a picture cover-fitted into a box (optionally through a css filter). */
function cover(ctx: Ctx, src: DrawSource | null | undefined, x: number, y: number, w: number, h: number, filter?: string) {
  if (!src) { ctx.fillStyle = '#1b2430'; ctx.fillRect(x, y, w, h); return; }
  try {
    const [sw, sh] = srcSize(src);
    const sc = Math.max(w / sw, h / sh);
    const dw = sw * sc, dh = sh * sc;
    if (filter) (ctx as any).filter = filter;
    ctx.drawImage(src as CanvasImageSource, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    if (filter) (ctx as any).filter = 'none';
  } catch { ctx.fillStyle = '#1b2430'; ctx.fillRect(x, y, w, h); }
}
function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
const photo = (a: D, i: number): DrawSource | null => a.photos?.[i] ?? (i % 2 === 0 ? a.curr : a.next || a.curr);

function draw(id: string, a: D) {
  const { ctx, W, H, inP, outP, t } = a;
  const s = Math.min(W, H);
  const k = inP;
  ctx.save(); ctx.globalAlpha = outP;
  switch (id) {
    case 'ex-target': {
      // reticle locks onto a subject: ring closes in, brackets snap, label slides out
      const x = W * num(a.tx.x, 0.5), y = H * num(a.tx.y, 0.45);
      const lock = eo(t / 0.6);
      const r = s * (0.09 + 0.12 * (1 - lock));
      ctx.lineWidth = Math.max(2, s * 0.0045);
      ctx.strokeStyle = ACCENT;
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * 0.6);
      ctx.setLineDash([s * 0.02, s * 0.012]);
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      ctx.setLineDash([]);
      // pulse
      const pp = (t % 1.2) / 1.2;
      ctx.globalAlpha = outP * (1 - pp) * 0.8 * lock;
      ctx.beginPath(); ctx.arc(x, y, r * (1 + pp * 0.7), 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = outP;
      // crosshair ticks
      const tk = s * 0.03;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        ctx.beginPath(); ctx.moveTo(x + dx * (r - tk * 0.4), y + dy * (r - tk * 0.4)); ctx.lineTo(x + dx * (r + tk), y + dy * (r + tk)); ctx.stroke();
      }
      ctx.fillStyle = ACCENT; ctx.beginPath(); ctx.arc(x, y, s * 0.006, 0, Math.PI * 2); ctx.fill();
      // leader line + label
      font(ctx, 900, s * 0.05, IMPACT);
      const lw = ctx.measureText(a.tx.label.toUpperCase()).width;
      const side = x > W * 0.6 || x + r + s * 0.06 + lw > W * 0.96 ? -1 : 1;
      const lx = x + side * (r + s * 0.05), ly = y - r * 0.8;
      const lp = eo((t - 0.45) / 0.4);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.5, s * 0.0025);
      ctx.beginPath(); ctx.moveTo(x + side * r * 0.72, y - r * 0.72); ctx.lineTo(x + side * r * 0.72 + (lx - x - side * r * 0.72) * lp, y - r * 0.72 + (ly - y + r * 0.72) * lp); ctx.stroke();
      ctx.globalAlpha = outP * lp;
      caps(ctx, a.tx.label.toUpperCase(), lx + side * s * 0.012, ly - s * 0.018, s * 0.05, '#ffffff', side > 0 ? 'left' : 'right');
      caps(ctx, a.tx.sub.toUpperCase(), lx + side * s * 0.012, ly + s * 0.03, s * 0.026, ACCENT, side > 0 ? 'left' : 'right', 700, SANS);
      break;
    }
    case 'ex-radar': {
      const x = W * num(a.tx.x, 0.5), y = H * num(a.tx.y, 0.5);
      ctx.strokeStyle = ACCENT;
      for (let i = 0; i < 3; i++) {
        const ph = ((t + i * 0.55) % 1.65) / 1.65;
        ctx.globalAlpha = outP * k * (1 - ph) * 0.9;
        ctx.lineWidth = Math.max(1.5, s * 0.004 * (1 - ph * 0.6));
        ctx.beginPath(); ctx.arc(x, y, s * (0.02 + ph * 0.24), 0, Math.PI * 2); ctx.stroke();
      }
      ctx.globalAlpha = outP;
      const g = ctx.createRadialGradient(x, y, 0, x, y, s * 0.03);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, ACCENT); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, s * 0.03 * back(k * 1.3), 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = outP * eo((t - 0.3) / 0.4);
      caps(ctx, a.tx.label.toUpperCase(), x, y + s * 0.1, s * 0.045, '#ffffff', 'center');
      caps(ctx, a.tx.sub.toUpperCase(), x, y + s * 0.145, s * 0.024, ACCENT, 'center', 700, SANS);
      break;
    }
    case 'ex-loupe': {
      // magnifying loupe: a circle that shows a part of the picture enlarged
      const src = a.photos?.[0] ?? a.curr;
      const x = W * num(a.tx.x, 0.42), y = H * num(a.tx.y, 0.48);
      const zoom = Math.max(1.5, Math.min(5, num(a.tx.zoom, 2.6)));
      const R = s * 0.17 * back(k * 1.2);
      const cx = x + (x > W * 0.5 ? -1 : 1) * s * 0.26, cy = Math.max(R + s * 0.04, Math.min(H - R - s * 0.04, y - s * 0.05));
      // small target ring + connector
      ctx.strokeStyle = ACCENT; ctx.lineWidth = Math.max(2, s * 0.004);
      ctx.beginPath(); ctx.arc(x, y, s * 0.04, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = outP * 0.8;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(cx, cy); ctx.stroke();
      ctx.globalAlpha = outP;
      if (R > 1) {
        ctx.save();
        ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();
        ctx.fillStyle = '#0b0f12'; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
        if (src) {
          try {
            const [sw, sh] = srcSize(src);
            const sc = Math.max(W / sw, H / sh);
            const px = (x - (W - sw * sc) / 2) / sc, py = (y - (H - sh * sc) / 2) / sc;
            const half = R / (sc * zoom);
            ctx.drawImage(src as CanvasImageSource, px - half, py - half, half * 2, half * 2, cx - R, cy - R, R * 2, R * 2);
          } catch { /* source not ready */ }
        }
        ctx.restore();
        ctx.lineWidth = Math.max(3, s * 0.008); ctx.strokeStyle = ACCENT;
        ctx.shadowColor = ACCENT; ctx.shadowBlur = s * 0.02;
        ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
        ctx.shadowBlur = 0;
      }
      ctx.globalAlpha = outP * eo((t - 0.4) / 0.4);
      caps(ctx, a.tx.label.toUpperCase(), cx, cy + R + s * 0.04, s * 0.036, '#ffffff', 'center');
      break;
    }
    case 'ex-keyword': {
      // a sentence slammed in heavy caps, the key words in orange
      ctx.fillStyle = `rgba(0,0,0,${0.35 * k})`; ctx.fillRect(0, 0, W, H);
      const pop = 0.82 + 0.18 * back(t / 0.28);
      ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(pop, pop); ctx.translate(-W / 2, -H / 2);
      ctx.globalAlpha = outP * clamp01(t / 0.08);
      const words = a.tx.text.split(/\s+/).filter(Boolean);
      const px = s * (words.length > 5 ? 0.075 : 0.1);
      font(ctx, 900, px, IMPACT);
      // two lines when long
      const lines: string[] = [];
      let cur = '';
      for (const w of words) { const n = cur ? cur + ' ' + w : w; if (ctx.measureText(n.toUpperCase()).width > W * 0.82 && cur) { lines.push(cur); cur = w; } else cur = n; }
      if (cur) lines.push(cur);
      lines.slice(0, 3).forEach((l, i, arr) => keyLine(ctx, l, a.tx.highlight, W / 2, H / 2 + (i - (arr.length - 1) / 2) * px * 1.1, px));
      ctx.restore();
      break;
    }
    case 'ex-stat': {
      // big orange number counting up, label in white caps underneath
      const x = W * 0.08, y = H * 0.5;
      const g = ctx.createLinearGradient(0, 0, W * 0.65, 0);
      g.addColorStop(0, `rgba(0,0,0,${0.6 * k})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const ramp = eo(t / 1.3);
      const n = parseFloat(a.tx.value.replace(/,/g, ''));
      const dec = Math.min(3, (a.tx.value.split('.')[1] || '').replace(/\D.*$/, '').length);
      const shown = isFinite(n) ? (n * ramp).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }) : a.tx.value;
      ctx.globalAlpha = outP * eo(t / 0.25);
      const w = caps(ctx, `${a.tx.prefix}${shown}${a.tx.suffix}`, x, y - s * 0.04, s * 0.17, ACCENT);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y + s * 0.06, Math.max(w, s * 0.3) * eo((t - 0.2) / 0.5), Math.max(2, s * 0.004));
      ctx.globalAlpha = outP * eo((t - 0.35) / 0.4);
      caps(ctx, a.tx.label.toUpperCase(), x, y + s * 0.11, s * 0.045, '#ffffff');
      break;
    }
    case 'ex-danger': {
      // danger meter filling to a level
      const lvl = Math.max(0, Math.min(10, num(a.tx.level, 8)));
      const x = W * 0.1, y = H * 0.78, w = W * 0.5, h = s * 0.03;
      ctx.globalAlpha = outP * eo(t / 0.3);
      caps(ctx, a.tx.label.toUpperCase(), x, y - s * 0.055, s * 0.04, '#ffffff');
      ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(x, y, w, h);
      const fill = (lvl / 10) * eo((t - 0.2) / 1.1);
      const gr = ctx.createLinearGradient(x, 0, x + w, 0);
      gr.addColorStop(0, '#ffd23d'); gr.addColorStop(0.55, ACCENT); gr.addColorStop(1, RED);
      ctx.fillStyle = gr; ctx.fillRect(x, y, w * fill, h);
      for (let i = 1; i < 10; i++) { ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(x + (w * i) / 10 - 1, y, 2, h); }
      caps(ctx, `${Math.round(lvl * clamp01(fill / Math.max(0.01, lvl / 10)))}/10`, x + w + s * 0.025, y + h / 2, s * 0.045, ACCENT);
      break;
    }
    case 'ex-heartbeat': {
      // ECG line drawn across the lower third, with a label
      const y = H * 0.8, amp = s * 0.07;
      const span = W * 0.84, x0 = W * 0.08;
      const prog = clamp01(t / 1.6);
      ctx.strokeStyle = ACCENT; ctx.lineWidth = Math.max(2, s * 0.005); ctx.lineJoin = 'round';
      ctx.shadowColor = ACCENT; ctx.shadowBlur = s * 0.015;
      ctx.beginPath();
      const steps = 220;
      for (let i = 0; i <= steps * prog; i++) {
        const u = i / steps;
        const ph = (u * 4) % 1;
        let v = 0;
        if (ph > 0.42 && ph < 0.46) v = -0.35; else if (ph >= 0.46 && ph < 0.5) v = 1; else if (ph >= 0.5 && ph < 0.54) v = -0.6; else if (ph > 0.65 && ph < 0.75) v = 0.18 * Math.sin(((ph - 0.65) / 0.1) * Math.PI);
        const px = x0 + u * span, py = y - v * amp;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke(); ctx.shadowBlur = 0;
      ctx.globalAlpha = outP * eo((t - 0.3) / 0.4);
      caps(ctx, a.tx.label.toUpperCase(), x0, y - amp - s * 0.04, s * 0.04, '#ffffff');
      caps(ctx, a.tx.sub.toUpperCase(), x0, y - amp - s * 0.0, s * 0.024, ACCENT, 'left', 700, SANS);
      break;
    }
    case 'ex-blueprint': {
      // dark blue technical grid over the picture, figure label and title
      ctx.fillStyle = `rgba(6,22,44,${0.62 * k})`; ctx.fillRect(0, 0, W, H);
      const gs = s * 0.06;
      ctx.strokeStyle = `rgba(120,190,255,${0.22 * k})`; ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = (W / 2) % gs; x < W; x += gs) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
      for (let y = (H / 2) % gs; y < H; y += gs) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
      ctx.stroke();
      // scanning line
      const sy = H * ((t * 0.35) % 1);
      ctx.fillStyle = `rgba(140,210,255,${0.18 * k})`; ctx.fillRect(0, sy, W, s * 0.006);
      ctx.globalAlpha = outP * eo((t - 0.2) / 0.4);
      caps(ctx, a.tx.fig.toUpperCase(), W * 0.06, H * 0.1, s * 0.026, '#9fd4ff', 'left', 700, MONO);
      caps(ctx, a.tx.title.toUpperCase(), W * 0.06, H * 0.17, s * 0.06, '#ffffff');
      // corner marks
      ctx.strokeStyle = '#9fd4ff'; ctx.lineWidth = Math.max(1.5, s * 0.003);
      const m = s * 0.05, L = s * 0.06;
      for (const [cx, cy, sx, sy2] of [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]]) {
        ctx.beginPath(); ctx.moveTo(cx, cy + sy2 * L); ctx.lineTo(cx, cy); ctx.lineTo(cx + sx * L, cy); ctx.stroke();
      }
      break;
    }
    case 'ex-strip-reveal': {
      // 5 horizontal strips slide in from alternating sides; the middle one is in colour
      const src = photo(a, 0);
      const n = 5, sh = H / n;
      for (let i = 0; i < n; i++) {
        const k = EASINGS.easeOut(clamp01((t - i * 0.12) / 0.6));
        const dir = i % 2 ? 1 : -1;
        const off = (1 - k) * W * dir;
        ctx.save(); ctx.beginPath(); ctx.rect(0, i * sh + 1, W, sh - 2); ctx.clip();
        ctx.translate(off, 0);
        cover(ctx, src, 0, 0, W, H, i === 2 ? 'none' : 'grayscale(1) contrast(1.1) brightness(0.85)');
        ctx.restore();
      }
      ctx.fillStyle = '#000'; for (let i = 1; i < n; i++) ctx.fillRect(0, i * sh - 1.5, W, 3);
      ctx.globalAlpha = outP * eo((t - 0.7) / 0.3);
      keyLine(ctx, a.tx.title, a.tx.highlight, W / 2, H * 0.5, s * 0.075);
      break;
    }
    case 'ex-triple-split': {
      const pw = W / 3;
      const words = [a.tx.w1, a.tx.w2, a.tx.w3];
      for (let i = 0; i < 3; i++) {
        const k = eo((t - i * 0.15) / 0.35);
        ctx.save(); ctx.beginPath(); ctx.rect(i * pw, 0, pw, H); ctx.clip();
        ctx.globalAlpha = outP * k;
        cover(ctx, photo(a, i), i * pw, (1 - k) * H * 0.08 * (i % 2 ? -1 : 1), pw, H);
        ctx.restore();
        const wk = back((t - 0.35 - i * 0.25) / 0.3);
        if (wk > 0.01) {
          ctx.save(); ctx.translate(i * pw + pw / 2, H * 0.82); ctx.scale(wk, wk);
          caps(ctx, (words[i] || '').toUpperCase(), 0, 0, s * 0.07, i === 2 ? RED : '#ffffff', 'center');
          ctx.restore();
        }
      }
      ctx.fillStyle = '#000'; ctx.fillRect(pw - 2, 0, 4, H); ctx.fillRect(pw * 2 - 2, 0, 4, H);
      break;
    }
    case 'ex-handdrawn': {
      // wobbly hand-drawn circle + arrow + sentence-case label, drawn on
      const x = W * num(a.tx.x, 0.5), y = H * num(a.tx.y, 0.45), r = s * num(a.tx.size, 0.12);
      const dk = clamp01(t / 0.55);
      ctx.strokeStyle = ACCENT; ctx.lineWidth = Math.max(3, s * 0.007); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      const steps = 60;
      for (let i = 0; i <= steps * dk; i++) {
        const u = i / steps, ang = -Math.PI * 0.6 + u * Math.PI * 2.15;
        const rr = r * (1 + 0.06 * Math.sin(u * 11 + 0.7) + 0.05 * u);
        const px = x + Math.cos(ang) * rr * 1.15, py = y + Math.sin(ang) * rr * 0.9;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
      const side = x > W * 0.55 ? -1 : 1;
      const ak = clamp01((t - 0.45) / 0.35);
      const ax0 = x + side * r * 1.25, ay0 = y - r * 0.35, ax1 = x + side * (r * 1.25 + s * 0.16), ay1 = y - r * 0.9;
      if (ak > 0) {
        const ex = ax1 + (ax0 - ax1) * ak, ey = ay1 + (ay0 - ay1) * ak;
        ctx.beginPath(); ctx.moveTo(ax1, ay1); ctx.quadraticCurveTo((ax0 + ax1) / 2, ay1, ex, ey); ctx.stroke();
        if (ak >= 1) {
          const ang = Math.atan2(ay0 - ay1, ax0 - (ax0 + ax1) / 2);
          ctx.beginPath(); ctx.moveTo(ax0, ay0); ctx.lineTo(ax0 - Math.cos(ang - 0.5) * s * 0.03, ay0 - Math.sin(ang - 0.5) * s * 0.03);
          ctx.moveTo(ax0, ay0); ctx.lineTo(ax0 - Math.cos(ang + 0.5) * s * 0.03, ay0 - Math.sin(ang + 0.5) * s * 0.03); ctx.stroke();
        }
      }
      ctx.globalAlpha = outP * eo((t - 0.75) / 0.3);
      ctx.save(); font(ctx, 600, s * 0.04, '"Segoe Print", "Comic Sans MS", "Segoe UI", sans-serif');
      ctx.fillStyle = '#fff'; ctx.textAlign = side > 0 ? 'left' : 'right'; ctx.textBaseline = 'middle'; shadowText(ctx, s * 0.04);
      ctx.fillText(a.tx.label, ax1 + side * s * 0.015, ay1 - s * 0.02); ctx.restore();
      break;
    }
    case 'ex-selection': {
      // dashed selection box draws itself around a region, with a small tag
      const x = W * num(a.tx.x, 0.35), y = H * num(a.tx.y, 0.3), w = W * num(a.tx.w, 0.3), h = H * num(a.tx.h, 0.35);
      const per = 2 * (w + h), dk = eo(t / 0.6);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(2, s * 0.004); ctx.setLineDash([s * 0.018, s * 0.012]);
      ctx.lineDashOffset = -t * s * 0.04;
      ctx.beginPath();
      let left = per * dk;
      const pts: [number, number][] = [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]];
      ctx.moveTo(x, y);
      for (let i = 1; i < pts.length && left > 0; i++) {
        const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
        const seg = Math.hypot(x1 - x0, y1 - y0), u = Math.min(1, left / seg);
        ctx.lineTo(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u); left -= seg;
      }
      ctx.stroke(); ctx.setLineDash([]);
      // corner squares
      ctx.fillStyle = ACCENT; const q = s * 0.012;
      if (dk >= 1) for (const [cx, cy] of pts.slice(0, 4)) ctx.fillRect(cx - q / 2, cy - q / 2, q, q);
      ctx.globalAlpha = outP * eo((t - 0.5) / 0.3);
      font(ctx, 800, s * 0.028, SANS);
      const tw = ctx.measureText(a.tx.label.toUpperCase()).width;
      ctx.fillStyle = ACCENT; ctx.fillRect(x, y - s * 0.05, tw + s * 0.03, s * 0.042);
      ctx.fillStyle = '#111'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(a.tx.label.toUpperCase(), x + s * 0.015, y - s * 0.029);
      break;
    }
    case 'ex-photo-card': {
      // the picture as a floating rounded card over a blurred, darkened copy of itself
      const src = photo(a, 0);
      ctx.save(); ctx.globalAlpha = outP * Math.min(1, inP * 1.5);
      cover(ctx, src, -W * 0.05, -H * 0.05, W * 1.1, H * 1.1, `blur(${Math.round(s * 0.02)}px) brightness(0.45)`);
      ctx.restore();
      const k = eo(t / 0.5);
      const cw = W * 0.62, ch = H * 0.62;
      const cx = W / 2 - cw / 2, cy = H / 2 - ch / 2 + (1 - k) * s * 0.06 - t * s * 0.006;
      ctx.save(); ctx.globalAlpha = outP * k;
      ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = s * 0.05; ctx.shadowOffsetY = s * 0.015;
      roundRect(ctx, cx, cy, cw, ch, s * 0.02); ctx.fillStyle = '#000'; ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.save(); roundRect(ctx, cx, cy, cw, ch, s * 0.02); ctx.clip();
      const z = 1 + t * 0.015;
      cover(ctx, src, cx - (cw * (z - 1)) / 2, cy - (ch * (z - 1)) / 2, cw * z, ch * z);
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = Math.max(1.5, s * 0.003); roundRect(ctx, cx, cy, cw, ch, s * 0.02); ctx.stroke();
      ctx.restore();
      if (a.tx.caption) { ctx.globalAlpha = outP * eo((t - 0.4) / 0.4); caps(ctx, a.tx.caption.toUpperCase(), W / 2, cy + ch + s * 0.05, s * 0.032, '#ffffff', 'center', 700, SANS); }
      break;
    }
    case 'ex-compare': {
      // two rounded picture cards side by side, VS in the middle
      ctx.fillStyle = `rgba(0,0,0,${0.75 * inP})`; ctx.fillRect(0, 0, W, H);
      const cw = W * 0.4, ch = H * 0.56, gap = W * 0.04;
      for (let i = 0; i < 2; i++) {
        const k = eo((t - i * 0.15) / 0.45);
        const x = W / 2 + (i ? gap / 2 : -gap / 2 - cw) + (1 - k) * (i ? 1 : -1) * W * 0.3, y = H * 0.18;
        ctx.save(); ctx.globalAlpha = outP * k;
        ctx.save(); roundRect(ctx, x, y, cw, ch, s * 0.02); ctx.clip(); cover(ctx, photo(a, i), x, y, cw, ch); ctx.restore();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1.5, s * 0.003); roundRect(ctx, x, y, cw, ch, s * 0.02); ctx.stroke();
        caps(ctx, (i ? a.tx.b : a.tx.a).toUpperCase(), x + cw / 2, y + ch + s * 0.06, s * 0.045, '#ffffff', 'center');
        ctx.restore();
      }
      const vk = back((t - 0.5) / 0.35);
      if (vk > 0.01) { ctx.save(); ctx.translate(W / 2, H * 0.18 + ch / 2); ctx.scale(vk, vk); caps(ctx, 'VS', 0, 0, s * 0.07, ACCENT, 'center'); ctx.restore(); }
      break;
    }
    case 'ex-dimension': {
      // dimension line with arrow heads measuring something on the picture
      const x0 = W * num(a.tx.x1, 0.25), x1 = W * num(a.tx.x2, 0.75), y = H * num(a.tx.y, 0.72);
      const k = eo(t / 0.6), mid = (x0 + x1) / 2, half = ((x1 - x0) / 2) * k;
      ctx.strokeStyle = '#ffffff'; ctx.fillStyle = '#ffffff'; ctx.lineWidth = Math.max(2, s * 0.004);
      ctx.beginPath(); ctx.moveTo(mid - half, y); ctx.lineTo(mid + half, y); ctx.stroke();
      const ah = s * 0.02;
      for (const [xx, d] of [[mid - half, 1], [mid + half, -1]] as const) {
        ctx.beginPath(); ctx.moveTo(xx, y); ctx.lineTo(xx + d * ah, y - ah * 0.6); ctx.lineTo(xx + d * ah, y + ah * 0.6); ctx.closePath(); ctx.fill();
        ctx.fillRect(xx - 1, y - s * 0.03, 2, s * 0.06);
      }
      ctx.globalAlpha = outP * eo((t - 0.45) / 0.3);
      font(ctx, 900, s * 0.05, IMPACT);
      const tw = ctx.measureText(a.tx.label.toUpperCase()).width;
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(mid - tw / 2 - s * 0.02, y - s * 0.085, tw + s * 0.04, s * 0.06);
      caps(ctx, a.tx.label.toUpperCase(), mid, y - s * 0.055, s * 0.05, ACCENT, 'center');
      break;
    }
    case 'ex-elevation': {
      // elevation profile: a ridge line draws left to right over navy, dotted threshold, altitude counter
      ctx.fillStyle = `rgba(11,17,24,${0.88 * inP})`; ctx.fillRect(0, 0, W, H);
      const x0 = W * 0.08, x1 = W * 0.92, base = H * 0.8, top = H * 0.28;
      const peak = num(a.tx.peak, 8848), thr = num(a.tx.threshold, 8000);
      const prof = (u: number) => clamp01(0.15 + 0.55 * u + 0.18 * Math.sin(u * 9) + 0.1 * Math.sin(u * 23 + 1) - 0.25 * Math.max(0, u - 0.8) * 4);
      const maxV = 0.95;
      const k = clamp01(t / 1.6);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(2, s * 0.004); ctx.lineJoin = 'round';
      ctx.beginPath();
      const N = 160;
      for (let i = 0; i <= N * k; i++) { const u = i / N; const px = x0 + u * (x1 - x0), py = base - (prof(u) / maxV) * (base - top); if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
      ctx.stroke();
      ctx.lineTo(x0 + k * (x1 - x0), base); ctx.lineTo(x0, base); ctx.closePath(); ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fill();
      const ty = base - (thr / peak) * (base - top);
      ctx.strokeStyle = ACCENT; ctx.setLineDash([s * 0.01, s * 0.01]); ctx.beginPath(); ctx.moveTo(x0, ty); ctx.lineTo(x0 + (x1 - x0) * eo(t / 0.8), ty); ctx.stroke(); ctx.setLineDash([]);
      caps(ctx, a.tx.zone.toUpperCase(), x1, ty - s * 0.025, s * 0.024, ACCENT, 'right', 700, SANS);
      const cur = Math.round(peak * eo(t / 1.6));
      caps(ctx, `${cur.toLocaleString('en-US')} ${a.tx.unit}`, x0, top - s * 0.06, s * 0.07, '#ffffff', 'left');
      caps(ctx, a.tx.title.toUpperCase(), x0, top - s * 0.12, s * 0.028, ACCENT, 'left', 700, SANS);
      break;
    }
    case 'ex-altitude': {
      // altitude ladder on the left: tick marks, an indicator that climbs to the value
      const x = W * 0.08, y0 = H * 0.86, y1 = H * 0.14;
      const max = num(a.tx.max, 9000), val = num(a.tx.value, 8848), step = num(a.tx.step, 1000);
      ctx.fillStyle = `rgba(0,0,0,${0.35 * inP})`; ctx.fillRect(0, 0, W * 0.32, H);
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = Math.max(1.5, s * 0.003);
      ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke();
      font(ctx, 600, s * 0.02, MONO); ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      for (let v = 0; v <= max; v += step) { const yy = y0 - (v / max) * (y0 - y1); ctx.fillRect(x, yy, s * 0.02, 1.5); ctx.fillText(v.toLocaleString('en-US'), x + s * 0.03, yy); }
      const cur = val * eo(t / 1.5), yy = y0 - (cur / max) * (y0 - y1);
      ctx.fillStyle = ACCENT; ctx.beginPath(); ctx.moveTo(x - s * 0.005, yy); ctx.lineTo(x - s * 0.03, yy - s * 0.015); ctx.lineTo(x - s * 0.03, yy + s * 0.015); ctx.closePath(); ctx.fill();
      ctx.fillRect(x, yy - 1.5, W * 0.2, 3);
      caps(ctx, `${Math.round(cur).toLocaleString('en-US')} ${a.tx.unit}`, x + W * 0.21, yy, s * 0.045, '#ffffff', 'left');
      caps(ctx, a.tx.label.toUpperCase(), x + W * 0.21, yy + s * 0.045, s * 0.022, ACCENT, 'left', 700, SANS);
      break;
    }
    case 'ex-globe': {
      // wireframe globe turning, a hotspot pulsing at a place, arcs to other places
      ctx.fillStyle = `rgba(13,21,32,${0.9 * inP})`; ctx.fillRect(0, 0, W, H);
      const cx = W / 2, cy = H * 0.5, R = s * 0.34 * (0.85 + 0.15 * eo(t / 1.2));
      const lat0 = (num(a.tx.lat, 28) * Math.PI) / 180, lonT = (num(a.tx.lon, 86) * Math.PI) / 180;
      const rot = lonT - 0.9 + eo(t / 2) * 0.9;
      const proj = (la: number, lo: number): [number, number, number] => {
        const x = Math.cos(la) * Math.sin(lo - rot), y = Math.sin(la), z = Math.cos(la) * Math.cos(lo - rot);
        const tilt = 0.35, y2 = y * Math.cos(tilt) - z * Math.sin(tilt), z2 = y * Math.sin(tilt) + z * Math.cos(tilt);
        return [cx + x * R, cy - y2 * R, z2];
      };
      ctx.fillStyle = 'rgba(40,80,120,0.25)'; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(160,200,255,0.35)'; ctx.lineWidth = 1;
      for (let la = -60; la <= 60; la += 30) { ctx.beginPath(); let pen = false; for (let lo = 0; lo <= 360; lo += 6) { const [px, py, z] = proj((la * Math.PI) / 180, (lo * Math.PI) / 180); if (z > 0) { if (!pen) ctx.moveTo(px, py); else ctx.lineTo(px, py); pen = true; } else pen = false; } ctx.stroke(); }
      for (let lo = 0; lo < 360; lo += 30) { ctx.beginPath(); let pen = false; for (let la = -90; la <= 90; la += 6) { const [px, py, z] = proj((la * Math.PI) / 180, (lo * Math.PI) / 180); if (z > 0) { if (!pen) ctx.moveTo(px, py); else ctx.lineTo(px, py); pen = true; } else pen = false; } ctx.stroke(); }
      ctx.strokeStyle = 'rgba(200,230,255,0.6)'; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
      const [hx, hy, hz] = proj(lat0, lonT);
      if (hz > 0) {
        const pk = clamp01((t - 1.2) / 0.3);
        for (let i = 0; i < 3 && pk > 0; i++) { const ph = ((t + i * 0.4) % 1.2) / 1.2; ctx.globalAlpha = outP * (1 - ph) * pk; ctx.strokeStyle = ACCENT; ctx.lineWidth = Math.max(1.5, s * 0.003); ctx.beginPath(); ctx.arc(hx, hy, s * (0.01 + ph * 0.06), 0, Math.PI * 2); ctx.stroke(); }
        ctx.globalAlpha = outP * pk; ctx.fillStyle = ACCENT; ctx.beginPath(); ctx.arc(hx, hy, s * 0.01, 0, Math.PI * 2); ctx.fill();
        // arcs to two other points
        ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = Math.max(1, s * 0.002);
        for (const [dla, dlo] of [[25, 40], [-30, -35]]) {
          const ak = eo((t - 1.4) / 0.7); if (ak <= 0) continue;
          const [ex, ey] = proj(lat0 + (dla * Math.PI) / 180, lonT + (dlo * Math.PI) / 180);
          const mx = (hx + ex) / 2, my = Math.min(hy, ey) - s * 0.1;
          ctx.beginPath(); ctx.moveTo(hx, hy);
          const N = 24; for (let i = 1; i <= N * ak; i++) { const u = i / N; const qx = (1 - u) * (1 - u) * hx + 2 * (1 - u) * u * mx + u * u * ex, qy = (1 - u) * (1 - u) * hy + 2 * (1 - u) * u * my + u * u * ey; ctx.lineTo(qx, qy); }
          ctx.stroke();
        }
        ctx.globalAlpha = outP * eo((t - 1.5) / 0.4);
        caps(ctx, a.tx.place.toUpperCase(), hx + s * 0.03, hy - s * 0.04, s * 0.045, '#ffffff', 'left');
      }
      break;
    }
    case 'ex-era': {
      // corner counter: "78 MILLION YEARS AGO" ticking toward the target
      const from = num(a.tx.from, 88), to = num(a.tx.to, 66);
      const k = eo(t / Math.max(0.8, (a.dur || 4) * 0.6));
      const v = Math.round(from + (to - from) * k);
      const x = W * 0.95, y = H * 0.1;
      ctx.globalAlpha = outP * eo(t / 0.3);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      font(ctx, 900, s * 0.06, IMPACT); const w1 = ctx.measureText(`${v}`).width;
      font(ctx, 700, s * 0.024, SANS); const w2 = ctx.measureText(a.tx.unit.toUpperCase()).width;
      const bw = Math.max(w1, w2) + s * 0.05;
      ctx.fillRect(x - bw, y - s * 0.045, bw + s * 0.01, s * 0.12);
      caps(ctx, `${v}`, x - s * 0.015, y, s * 0.06, '#ffffff', 'right');
      caps(ctx, a.tx.unit.toUpperCase(), x - s * 0.015, y + s * 0.05, s * 0.024, ACCENT, 'right', 700, SANS);
      break;
    }
    case 'ex-progress': {
      // progress card: big number over a bar that fills
      const cw = Math.min(W * 0.6, s * 1.0), ch = s * 0.2, cx = W / 2 - cw / 2, cy = H * 0.66;
      const k = eo(t / 0.4);
      ctx.save(); ctx.globalAlpha = outP * k;
      roundRect(ctx, cx, cy + (1 - k) * s * 0.04, cw, ch, s * 0.02); ctx.fillStyle = 'rgba(16,20,26,0.85)'; ctx.fill();
      const fill = clamp01(num(a.tx.percent, 70) / 100) * eo((t - 0.3) / 1.2);
      ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(cx + s * 0.04, cy + ch * 0.7, cw - s * 0.08, s * 0.02);
      ctx.fillStyle = ACCENT; ctx.fillRect(cx + s * 0.04, cy + ch * 0.7, (cw - s * 0.08) * fill, s * 0.02);
      caps(ctx, `${Math.round(num(a.tx.value, 16) * eo((t - 0.3) / 1.2))} ${a.tx.unit}`.toUpperCase(), cx + s * 0.04, cy + ch * 0.35, s * 0.06, '#ffffff', 'left');
      caps(ctx, a.tx.label.toUpperCase(), cx + cw - s * 0.04, cy + ch * 0.35, s * 0.024, ACCENT, 'right', 700, SANS);
      ctx.restore();
      break;
    }
    case 'ex-ping': {
      // map pin drops, pings, place + coordinates
      const x = W * num(a.tx.x, 0.55), y = H * num(a.tx.y, 0.5);
      const drop = back(t / 0.45);
      const py = y - s * 0.25 * (1 - drop);
      for (let i = 0; i < 2; i++) {
        const ph = ((t - 0.35 + i * 0.6) % 1.2) / 1.2;
        if (t < 0.35) break;
        ctx.globalAlpha = outP * (1 - ph) * 0.8;
        ctx.strokeStyle = ACCENT; ctx.lineWidth = Math.max(1.5, s * 0.003);
        ctx.beginPath(); ctx.ellipse(x, y, s * (0.02 + ph * 0.12), s * (0.008 + ph * 0.045), 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.globalAlpha = outP;
      ctx.save(); ctx.translate(x, py);
      ctx.fillStyle = ACCENT; ctx.beginPath(); ctx.arc(0, -s * 0.045, s * 0.03, Math.PI, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, -s * 0.046, s * 0.011, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.globalAlpha = outP * eo((t - 0.45) / 0.4);
      // label on the side with room
      font(ctx, 900, s * 0.05, IMPACT);
      const lw = ctx.measureText(a.tx.place.toUpperCase()).width;
      const right = x + s * 0.05 + lw < W * 0.96;
      const lx = right ? x + s * 0.05 : x - s * 0.05;
      caps(ctx, a.tx.place.toUpperCase(), lx, y - s * 0.06, s * 0.05, '#ffffff', right ? 'left' : 'right');
      caps(ctx, a.tx.coords, lx, y - s * 0.015, s * 0.024, ACCENT, right ? 'left' : 'right', 700, MONO);
      break;
    }
  }
  ctx.restore();
}

const P = (id: string, name: string, dur: number, fields: TemplateDef['fields'], fullFrame = false, photos?: number): TemplateDef => ({
  id, name, group: 'Explorer', defaultDuration: dur, fields, fullFrame, photos, draw: (a: D) => draw(id, a),
});

export const TEMPLATES5: TemplateDef[] = [
  P('ex-keyword', 'Keyword Slam', 2.6, [f('text', 'Text', 'Nobody has ever come back'), f('highlight', 'Orange words', 'come back')], true),
  P('ex-stat', 'Orange Stat', 3.5, [f('value', 'Number', '1500'), f('prefix', 'Before', ''), f('suffix', 'After', ' KM'), f('label', 'Label', 'of unmapped jungle')]),
  P('ex-target', 'Target Lock', 3.5, [f('label', 'Label', 'Apex predator'), f('sub', 'Small line', 'Up to 3 metres'), f('x', 'Position X (0–1)', '0.5'), f('y', 'Position Y (0–1)', '0.45')]),
  P('ex-radar', 'Radar Pulse', 3.5, [f('label', 'Label', 'Signal lost'), f('sub', 'Small line', 'Last known position'), f('x', 'Position X (0–1)', '0.5'), f('y', 'Position Y (0–1)', '0.42')]),
  P('ex-loupe', 'Detail Loupe', 4, [f('label', 'Label', 'Look closer'), f('x', 'Point X (0–1)', '0.42'), f('y', 'Point Y (0–1)', '0.48'), f('zoom', 'Zoom (1.5–5)', '2.6')], false, 1),
  P('ex-danger', 'Danger Meter', 3.5, [f('label', 'Label', 'Danger level'), f('level', 'Level (0–10)', '9')]),
  P('ex-heartbeat', 'Heartbeat Line', 3.5, [f('label', 'Label', 'Heart rate'), f('sub', 'Small line', 'Survival mode')]),
  P('ex-blueprint', 'Blueprint Grid', 4.5, [f('fig', 'Figure label', 'FIG. 01 — ANATOMY'), f('title', 'Title', 'Built to hunt')], true),
  P('ex-strip-reveal', 'Strip Reveal', 3.5, [f('title', 'Title', 'The conquered'), f('highlight', 'Orange words', 'conquered')], true, 1),
  P('ex-triple-split', 'Triple Split', 3, [f('w1', 'Word 1', 'But'), f('w2', 'Word 2', 'they'), f('w3', 'Word 3', 'aren’t')], true, 3),
  P('ex-handdrawn', 'Hand-drawn Circle', 3.5, [f('label', 'Label', 'holding a grudge'), f('x', 'Position X (0–1)', '0.5'), f('y', 'Position Y (0–1)', '0.45'), f('size', 'Size (0.05–0.3)', '0.12')]),
  P('ex-selection', 'Selection Box', 3.5, [f('label', 'Tag', 'Endemic'), f('x', 'Left (0–1)', '0.35'), f('y', 'Top (0–1)', '0.3'), f('w', 'Width (0–1)', '0.3'), f('h', 'Height (0–1)', '0.35')]),
  P('ex-photo-card', 'Floating Photo Card', 4, [f('caption', 'Caption', 'The last photo, 1952')], true, 1),
  P('ex-compare', 'Rounded Compare', 4, [f('a', 'Left label', 'Then'), f('b', 'Right label', 'Now')], true, 2),
  P('ex-dimension', 'Dimension Line', 3.5, [f('label', 'Measure', '40 ft'), f('x1', 'From X (0–1)', '0.25'), f('x2', 'To X (0–1)', '0.75'), f('y', 'Line Y (0–1)', '0.72')]),
  P('ex-elevation', 'Elevation Profile', 4.5, [f('title', 'Title', 'Mount Everest'), f('peak', 'Peak', '8848'), f('unit', 'Unit', 'm'), f('threshold', 'Danger line', '8000'), f('zone', 'Danger line label', 'Death zone')], true),
  P('ex-altitude', 'Altitude Ladder', 4, [f('label', 'Label', 'Summit'), f('value', 'Value', '8848'), f('max', 'Top of ladder', '9000'), f('step', 'Tick every', '1000'), f('unit', 'Unit', 'm')]),
  P('ex-globe', 'Globe Hotspot', 4.5, [f('place', 'Place', 'Himalayas'), f('lat', 'Latitude', '28'), f('lon', 'Longitude', '86')], true),
  P('ex-era', 'Era Counter', 4, [f('from', 'From', '88'), f('to', 'To', '66'), f('unit', 'Unit', 'million years ago')]),
  P('ex-progress', 'Progress Card', 3.5, [f('value', 'Number', '16'), f('unit', 'Unit', 'days'), f('label', 'Label', 'without food'), f('percent', 'Bar %', '70')]),
  P('ex-ping', 'Map Ping', 4, [f('place', 'Place', 'Congo Basin'), f('coords', 'Coordinates', '0.52° S, 21.47° E'), f('x', 'Position X (0–1)', '0.55'), f('y', 'Position Y (0–1)', '0.5')]),
];
