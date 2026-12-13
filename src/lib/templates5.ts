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
  P('ex-ping', 'Map Ping', 4, [f('place', 'Place', 'Congo Basin'), f('coords', 'Coordinates', '0.52° S, 21.47° E'), f('x', 'Position X (0–1)', '0.55'), f('y', 'Position Y (0–1)', '0.5')]),
];
