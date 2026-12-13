// History Desk templates — the "investigator's desk" look of history video
// essays: photos and clippings laid on a dark felt desk with real shadows,
// typewriter captions in boxes, red editor's marker circles / underlines /
// stamps, an old paper map with a red route, a glitch statement for turning
// points, a checklist that ticks itself and sticky notes.
import type { TemplateDef, TemplateDrawArgs } from './templates';
import type { DrawSource } from './render';
import { font, wrap, EASINGS, clamp01 } from './templates';
import { feltDesk } from './docpacks';

type D = TemplateDrawArgs;
type Ctx = D['ctx'];
const RED = '#d32f2f';
const PAPER = '#efe6d2';
const INK = '#1d1a16';
const SANS = '"Segoe UI", Inter, Arial, sans-serif';
const HEAVY = '"Segoe UI Black", "Arial Black", "Segoe UI", sans-serif';
const MONO = '"Courier New", Courier, monospace';
const HAND = '"Segoe Print", "Comic Sans MS", "Segoe UI", sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';
const f = (key: string, label: string, def: string, multiline = false) => ({ key, label, def, multiline });
const eo = (x: number) => EASINGS.easeOut(clamp01(x));
const back = (x: number) => EASINGS.back(clamp01(x));
const num = (v: string, d: number) => { const n = parseFloat(v); return isFinite(n) ? n : d; };
const hash = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

function srcSize(s: DrawSource): [number, number] {
  const a = s as any;
  return [a.videoWidth || a.naturalWidth || a.width || 1, a.videoHeight || a.naturalHeight || a.height || 1];
}
function cover(ctx: Ctx, src: DrawSource | null | undefined, x: number, y: number, w: number, h: number, filter?: string) {
  if (!src) { ctx.fillStyle = '#39413e'; ctx.fillRect(x, y, w, h); return; }
  try {
    const [sw, sh] = srcSize(src);
    const sc = Math.max(w / sw, h / sh);
    if (filter) (ctx as any).filter = filter;
    ctx.drawImage(src as CanvasImageSource, x + (w - sw * sc) / 2, y + (h - sh * sc) / 2, sw * sc, sh * sc);
    if (filter) (ctx as any).filter = 'none';
  } catch { ctx.fillStyle = '#39413e'; ctx.fillRect(x, y, w, h); }
}
const photo = (a: D, i: number): DrawSource | null => a.photos?.[i] ?? (i % 2 === 0 ? a.curr : a.next || a.curr);

/** A polaroid on the desk: white border, soft shadow, slight tilt, optional typed caption on the border. */
function polaroid(ctx: Ctx, src: DrawSource | null, cx: number, cy: number, w: number, rot: number, caption: string, typed: number, s: number, bw = true) {
  const h = w * 0.82, b = w * 0.05, bottom = w * 0.17;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot);
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = s * 0.035; ctx.shadowOffsetX = s * 0.008; ctx.shadowOffsetY = s * 0.014;
  ctx.fillStyle = '#f4f1ea'; ctx.fillRect(-w / 2, -h / 2, w, h + bottom - b);
  ctx.shadowColor = 'transparent';
  ctx.save(); ctx.beginPath(); ctx.rect(-w / 2 + b, -h / 2 + b, w - b * 2, h - b * 2); ctx.clip();
  cover(ctx, src, -w / 2 + b, -h / 2 + b, w - b * 2, h - b * 2, bw ? 'grayscale(1) contrast(1.1) brightness(0.95)' : 'none');
  ctx.restore();
  if (caption) {
    font(ctx, 400, Math.max(10, w * 0.06), HAND);
    ctx.fillStyle = '#2a2520'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(caption.slice(0, Math.floor(caption.length * clamp01(typed))), 0, h / 2 + (bottom - b) / 2 - b * 0.2);
  }
  ctx.restore();
}

/** A red marker circle drawn around (x,y), slightly uneven, `k` = 0→1 drawn. */
function markerCircle(ctx: Ctx, x: number, y: number, rx: number, ry: number, k: number, s: number) {
  ctx.save(); ctx.strokeStyle = RED; ctx.lineWidth = Math.max(3, s * 0.008); ctx.lineCap = 'round'; ctx.globalAlpha *= 0.92;
  ctx.beginPath();
  const n = 48;
  for (let i = 0; i <= n * clamp01(k); i++) {
    const u = i / n, ang = -Math.PI * 0.75 + u * Math.PI * 2.12;
    const r = 1 + 0.05 * Math.sin(u * 7 + 1) + 0.04 * u;
    const px = x + Math.cos(ang) * rx * r, py = y + Math.sin(ang) * ry * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke(); ctx.restore();
}

/** Typewriter text in a dark box with a red bar on the left. */
function typedBox(ctx: Ctx, text: string, x: number, y: number, maxW: number, px: number, t: number, s: number) {
  font(ctx, 700, px, MONO);
  const lines = wrap(ctx, text.toUpperCase(), maxW).slice(0, 3);
  const total = lines.join(' ').length;
  let shown = Math.floor(Math.max(0, t - 0.15) / 0.04);
  const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + px * 1.4;
  const h = lines.length * px * 1.35 + px * 0.8;
  ctx.fillStyle = `rgba(12,14,13,${0.82 * eo(t / 0.25)})`; ctx.fillRect(x, y, w * eo(t / 0.25), h);
  ctx.fillStyle = RED; ctx.fillRect(x, y, Math.max(3, s * 0.006), h * eo(t / 0.25));
  ctx.fillStyle = '#f2f2ee'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  lines.forEach((l, i) => {
    const part = l.slice(0, Math.max(0, shown)); shown -= l.length + 1;
    ctx.fillText(part, x + px * 0.7, y + px * 0.4 + px * 1.35 * (i + 0.5));
    if (shown < 0 && shown > -l.length - 2 && Math.floor(t * 2.5) % 2 === 0 && part.length < l.length) ctx.fillRect(x + px * 0.7 + ctx.measureText(part).width + 2, y + px * 0.4 + px * 1.35 * i + px * 0.15, px * 0.5, px * 0.95);
  });
  return { w, h, done: Math.floor(Math.max(0, t - 0.15) / 0.04) >= total };
}

function draw(id: string, a: D) {
  const { ctx, W, H, inP, outP, t, tx } = a;
  const s = Math.min(W, H);
  ctx.save(); ctx.globalAlpha = outP;
  switch (id) {
    case 'hd-desk-photo': {
      feltDesk(ctx, W, H, Math.min(1, inP * 1.4));
      const k = eo(t / 0.55);
      const w = Math.min(W * 0.46, s * 0.78);
      polaroid(ctx, photo(a, 0), W / 2 + (1 - k) * W * 0.4, H * 0.47 + (1 - k) * s * 0.05, w * (1 + t * 0.012), -0.025 + (1 - k) * 0.12, tx.caption, (t - 0.5) / 1.2, s);
      break;
    }
    case 'hd-desk-collage': {
      feltDesk(ctx, W, H, Math.min(1, inP * 1.4));
      const spots: [number, number, number][] = [[0.27, 0.42, -0.07], [0.52, 0.56, 0.04], [0.76, 0.4, -0.02]];
      const caps = [tx.c1, tx.c2, tx.c3];
      spots.forEach(([x, y, r], i) => {
        const k = eo((t - i * 0.25) / 0.5);
        if (k <= 0) return;
        ctx.save(); ctx.globalAlpha = outP * Math.min(1, k * 2);
        polaroid(ctx, photo(a, i), W * x, H * y - (1 - k) * s * 0.12, Math.min(W * 0.28, s * 0.5), r, caps[i] || '', (t - 0.5 - i * 0.25) / 0.8, s);
        ctx.restore();
      });
      if (tx.note) {
        const k = back((t - 0.9) / 0.4);
        if (k > 0.01) {
          ctx.save(); ctx.translate(W * 0.17, H * 0.76); ctx.rotate(0.06); ctx.scale(k, k);
          ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = s * 0.02; ctx.shadowOffsetY = s * 0.008;
          ctx.fillStyle = '#ffe873'; ctx.fillRect(-s * 0.13, -s * 0.1, s * 0.26, s * 0.2); ctx.shadowColor = 'transparent';
          font(ctx, 400, s * 0.03, HAND); ctx.fillStyle = '#2a2520'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          wrap(ctx, tx.note, s * 0.22).slice(0, 3).forEach((l, j, arr) => ctx.fillText(l, 0, (j - (arr.length - 1) / 2) * s * 0.04));
          ctx.restore();
        }
      }
      break;
    }
    case 'hd-clipping': {
      // newspaper clipping on the desk; a red marker box draws around the key phrase; a stamp lands
      feltDesk(ctx, W, H, Math.min(1, inP * 1.4));
      const k = eo(t / 0.5);
      const cw = Math.min(W * 0.6, s * 1.05), ch = s * 0.62;
      ctx.save(); ctx.translate(W / 2, H / 2 + (1 - k) * s * 0.3); ctx.rotate(0.02);
      ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = s * 0.03; ctx.shadowOffsetY = s * 0.012;
      // torn edges
      ctx.fillStyle = PAPER; ctx.beginPath();
      ctx.moveTo(-cw / 2, -ch / 2);
      for (let i = 0; i <= 30; i++) ctx.lineTo(-cw / 2 + (cw * i) / 30, -ch / 2 + (hash(i) - 0.5) * s * 0.012);
      for (let i = 0; i <= 30; i++) ctx.lineTo(cw / 2 - (cw * i) / 30, ch / 2 + (hash(i + 40) - 0.5) * s * 0.012);
      ctx.closePath(); ctx.fill(); ctx.shadowColor = 'transparent';
      ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      font(ctx, 700, s * 0.022, SERIF); ctx.fillText(tx.paper.toUpperCase(), 0, -ch / 2 + s * 0.05);
      ctx.fillRect(-cw * 0.42, -ch / 2 + s * 0.075, cw * 0.84, 1.5);
      font(ctx, 900, s * 0.058, SERIF);
      const hl = wrap(ctx, tx.headline.toUpperCase(), cw * 0.86).slice(0, 2);
      hl.forEach((l, i) => ctx.fillText(l, 0, -ch / 2 + s * 0.14 + i * s * 0.07));
      // body lines (greeked text)
      const by = -ch / 2 + s * 0.14 + hl.length * s * 0.07 + s * 0.02;
      for (let i = 0; i < 6; i++) { ctx.fillStyle = 'rgba(29,26,22,0.55)'; ctx.fillRect(-cw * 0.42, by + i * s * 0.03, cw * (0.84 - (i === 5 ? 0.35 : hash(i + 7) * 0.08)), s * 0.009); }
      // red marker box around the headline
      const bw = cw * 0.9, bh = hl.length * s * 0.07 + s * 0.02, bx = -bw / 2, byy = -ch / 2 + s * 0.1;
      const mk = clamp01((t - 0.6) / 0.5);
      ctx.strokeStyle = RED; ctx.lineWidth = Math.max(3, s * 0.007); ctx.lineJoin = 'round';
      const per = 2 * (bw + bh); let left = per * mk;
      const pts: [number, number][] = [[bx, byy], [bx + bw, byy + 2], [bx + bw - 2, byy + bh], [bx + 1, byy + bh - 2], [bx, byy]];
      ctx.beginPath(); ctx.moveTo(bx, byy);
      for (let i = 1; i < pts.length && left > 0; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; const seg = Math.hypot(x1 - x0, y1 - y0), u = Math.min(1, left / seg); ctx.lineTo(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u); left -= seg; }
      ctx.stroke();
      // stamp
      if (tx.stamp && t > 1.2) {
        const st = back((t - 1.2) / 0.25);
        ctx.save(); ctx.translate(cw * 0.25, ch * 0.22); ctx.rotate(-0.2); ctx.scale(1.8 - 0.8 * st, 1.8 - 0.8 * st);
        ctx.globalAlpha *= clamp01((t - 1.2) / 0.12) * 0.85;
        font(ctx, 900, s * 0.05, HEAVY); const sw = ctx.measureText(tx.stamp.toUpperCase()).width;
        ctx.strokeStyle = RED; ctx.lineWidth = Math.max(3, s * 0.006); ctx.strokeRect(-sw / 2 - s * 0.02, -s * 0.04, sw + s * 0.04, s * 0.08);
        ctx.fillStyle = RED; ctx.fillText(tx.stamp.toUpperCase(), 0, 0);
        ctx.restore();
      }
      ctx.restore();
      break;
    }
    case 'hd-map-route': {
      // old paper map, red circles on two places, a dotted route drawing between them
      ctx.save(); ctx.globalAlpha = outP * Math.min(1, inP * 1.4);
      ctx.fillStyle = '#d9c9a3'; ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 900; i++) { ctx.fillStyle = `rgba(90,60,30,${0.05 * hash(i)})`; ctx.fillRect(hash(i * 2.3) * W, hash(i * 5.1) * H, s * 0.02 * hash(i + 3), s * 0.02 * hash(i + 5)); }
      ctx.strokeStyle = 'rgba(90,65,40,0.25)'; ctx.lineWidth = 1;
      for (let i = 1; i < 8; i++) { ctx.beginPath(); ctx.moveTo(0, (H * i) / 8); ctx.lineTo(W, (H * i) / 8); ctx.stroke(); ctx.beginPath(); ctx.moveTo((W * i) / 8, 0); ctx.lineTo((W * i) / 8, H); ctx.stroke(); }
      // land blobs
      ctx.fillStyle = 'rgba(140,110,70,0.22)';
      for (let b = 0; b < 4; b++) {
        // smooth coastline: a closed curve through 36 points, drawn with midpoint quadratics
        const cx = W * (0.2 + hash(b) * 0.6), cy = H * (0.2 + hash(b + 9) * 0.6);
        const pts: [number, number][] = [];
        for (let i = 0; i < 36; i++) { const ang = (i / 36) * Math.PI * 2; const r = s * (0.17 + 0.06 * Math.sin(ang * 3 + b) + 0.025 * Math.sin(ang * 7 + b * 2) + 0.012 * Math.sin(ang * 13 + b)); pts.push([cx + Math.cos(ang) * r * 1.4, cy + Math.sin(ang) * r]); }
        ctx.beginPath(); ctx.moveTo((pts[0][0] + pts[35][0]) / 2, (pts[0][1] + pts[35][1]) / 2);
        for (let i = 0; i < 36; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % 36]; ctx.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2); }
        ctx.fill(); ctx.strokeStyle = 'rgba(110,80,45,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
      }
      const g = ctx.createRadialGradient(W / 2, H / 2, s * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(40,25,10,0.55)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.restore();
      const ax = W * num(tx.ax, 0.3), ay = H * num(tx.ay, 0.42), bx = W * num(tx.bx, 0.7), by = H * num(tx.by, 0.6);
      markerCircle(ctx, ax, ay, s * 0.045, s * 0.04, (t - 0.2) / 0.4, s);
      const rk = clamp01((t - 0.6) / 1.2);
      ctx.strokeStyle = RED; ctx.lineWidth = Math.max(2.5, s * 0.005); ctx.setLineDash([s * 0.014, s * 0.01]);
      ctx.beginPath(); ctx.moveTo(ax, ay);
      const mx = (ax + bx) / 2, my = Math.min(ay, by) - s * 0.12;
      for (let i = 1; i <= 40 * rk; i++) { const u = i / 40; ctx.lineTo((1 - u) * (1 - u) * ax + 2 * (1 - u) * u * mx + u * u * bx, (1 - u) * (1 - u) * ay + 2 * (1 - u) * u * my + u * u * by); }
      ctx.stroke(); ctx.setLineDash([]);
      if (rk >= 1) markerCircle(ctx, bx, by, s * 0.045, s * 0.04, (t - 1.8) / 0.4, s);
      font(ctx, 700, s * 0.034, MONO); ctx.fillStyle = INK; ctx.textBaseline = 'middle';
      ctx.globalAlpha = outP * eo((t - 0.4) / 0.3); ctx.textAlign = 'center'; ctx.fillText(tx.from.toUpperCase(), ax, ay + s * 0.075);
      ctx.globalAlpha = outP * eo((t - 1.9) / 0.3); ctx.fillText(tx.to.toUpperCase(), bx, by + s * 0.075);
      break;
    }
    case 'hd-markup': {
      // red marker circle + arrow + typed label over the picture
      const x = W * num(tx.x, 0.5), y = H * num(tx.y, 0.42), r = s * num(tx.size, 0.12);
      markerCircle(ctx, x, y, r * 1.15, r * 0.95, t / 0.5, s);
      const side = x > W * 0.55 ? -1 : 1;
      const ak = clamp01((t - 0.45) / 0.3);
      const x0 = x + side * r * 1.3, y0 = y + r * 0.6, x1 = x + side * (r * 1.3 + s * 0.14), y1 = y + r * 1.4;
      ctx.strokeStyle = RED; ctx.lineWidth = Math.max(3, s * 0.008); ctx.lineCap = 'round';
      if (ak > 0) {
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 + (x0 - x1) * ak, y1 + (y0 - y1) * ak); ctx.stroke();
        if (ak >= 1) { const ang = Math.atan2(y0 - y1, x0 - x1); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 - Math.cos(ang - 0.5) * s * 0.03, y0 - Math.sin(ang - 0.5) * s * 0.03); ctx.moveTo(x0, y0); ctx.lineTo(x0 - Math.cos(ang + 0.5) * s * 0.03, y0 - Math.sin(ang + 0.5) * s * 0.03); ctx.stroke(); }
      }
      if (t > 0.7) {
        font(ctx, 700, s * 0.03, MONO);
        const lw = ctx.measureText(tx.label.toUpperCase()).width + s * 0.05;
        typedBox(ctx, tx.label, side > 0 ? x1 - s * 0.01 : x1 - lw + s * 0.01, y1 + s * 0.01, W * 0.4, s * 0.03, t - 0.7, s);
      }
      break;
    }
    case 'hd-typed-caption': {
      // typewriter caption in a box, lower left, over the picture
      typedBox(ctx, tx.text, W * 0.06, H * 0.72, W * 0.6, s * 0.034, t, s);
      break;
    }
    case 'hd-glitch-statement': {
      // two-part statement on black: part one, then the turn in red — with a glitch zoom hit
      ctx.fillStyle = `rgba(5,6,6,${0.92 * Math.min(1, inP * 1.6)})`; ctx.fillRect(0, 0, W, H);
      const turn = Math.max(0.9, num(tx.at, 1.1));
      const hit = t >= turn ? clamp01((t - turn) / 0.25) : 0;
      const zoom = 1 + (t >= turn ? (1 - hit) * 0.08 : 0);
      ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(zoom, zoom); ctx.translate(-W / 2, -H / 2);
      const px = s * 0.075;
      font(ctx, 900, px, HEAVY); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const draw2 = (txt: string, y: number, col: string, k: number, jitter: number) => {
        if (k <= 0) return;
        ctx.save(); ctx.globalAlpha *= k;
        if (jitter > 0) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = 'rgba(255,0,60,0.7)'; ctx.fillText(txt, W / 2 - jitter, y);
          ctx.fillStyle = 'rgba(0,220,255,0.7)'; ctx.fillText(txt, W / 2 + jitter, y);
          ctx.globalCompositeOperation = 'source-over';
        }
        ctx.fillStyle = col; ctx.fillText(txt, W / 2, y); ctx.restore();
      };
      const j = t >= turn && t < turn + 0.3 ? (hash(Math.floor(t * 40)) - 0.3) * px * 0.25 : 0;
      draw2(tx.first.toUpperCase(), H * 0.43, '#f2f2ee', eo(t / 0.25), t < 0.2 ? px * 0.1 : 0);
      draw2(tx.second.toUpperCase(), H * 0.57, RED, t >= turn ? 1 : 0, j);
      if (t >= turn && t < turn + 0.12) { ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(0, 0, W, H); }
      ctx.restore();
      break;
    }
    case 'hd-checklist': {
      // a checklist that ticks itself, item by item, on a dark card
      const items = [tx.i1, tx.i2, tx.i3, tx.i4].filter(Boolean);
      const cw = Math.min(W * 0.62, s * 1.05), lh = s * 0.085, ch = lh * items.length + s * 0.14;
      const cx = W / 2 - cw / 2, cy = H / 2 - ch / 2;
      ctx.fillStyle = `rgba(12,14,13,${0.86 * eo(t / 0.3)})`; ctx.fillRect(cx, cy, cw, ch);
      ctx.fillStyle = RED; ctx.fillRect(cx, cy, cw * eo(t / 0.4), Math.max(3, s * 0.005));
      font(ctx, 800, s * 0.03, SANS); ctx.fillStyle = '#f2f2ee'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(tx.title.toUpperCase(), cx + s * 0.04, cy + s * 0.055);
      items.forEach((it, i) => {
        const k = eo((t - 0.4 - i * 0.45) / 0.3);
        const y = cy + s * 0.12 + lh * (i + 0.5);
        ctx.save(); ctx.globalAlpha *= k;
        ctx.strokeStyle = '#f2f2ee'; ctx.lineWidth = Math.max(1.5, s * 0.003); ctx.strokeRect(cx + s * 0.04, y - s * 0.018, s * 0.036, s * 0.036);
        const tick = clamp01((t - 0.65 - i * 0.45) / 0.2);
        if (tick > 0) { ctx.strokeStyle = RED; ctx.lineWidth = Math.max(3, s * 0.007); ctx.beginPath(); ctx.moveTo(cx + s * 0.045, y); ctx.lineTo(cx + s * 0.045 + s * 0.012 * Math.min(1, tick * 2), y + s * 0.014 * Math.min(1, tick * 2)); if (tick > 0.5) ctx.lineTo(cx + s * 0.057 + s * 0.03 * (tick - 0.5) * 2, y + s * 0.014 - s * 0.04 * (tick - 0.5) * 2); ctx.stroke(); }
        font(ctx, 400, s * 0.032, MONO); ctx.fillStyle = '#f2f2ee'; ctx.fillText(it, cx + s * 0.1, y);
        ctx.restore();
      });
      break;
    }
    case 'hd-sticky': {
      const x = W * num(tx.x, 0.75), y = H * num(tx.y, 0.3);
      const k = back(t / 0.35);
      ctx.save(); ctx.translate(x, y); ctx.rotate(0.05); ctx.scale(k, k);
      ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = s * 0.02; ctx.shadowOffsetY = s * 0.008;
      ctx.fillStyle = '#ffe873'; ctx.fillRect(-s * 0.15, -s * 0.12, s * 0.3, s * 0.24); ctx.shadowColor = 'transparent';
      ctx.fillStyle = 'rgba(0,0,0,0.06)'; ctx.fillRect(-s * 0.15, -s * 0.12, s * 0.3, s * 0.03);
      font(ctx, 400, s * 0.034, HAND); ctx.fillStyle = '#2a2520'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const L = wrap(ctx, tx.text, s * 0.25).slice(0, 4);
      const shown = Math.floor(Math.max(0, t - 0.3) / 0.05);
      let left = shown;
      L.forEach((l, j) => { ctx.fillText(l.slice(0, Math.max(0, left)), 0, (j - (L.length - 1) / 2) * s * 0.045 + s * 0.01); left -= l.length; });
      ctx.restore();
      break;
    }
  }
  ctx.restore();
}

const P = (id: string, name: string, dur: number, fields: TemplateDef['fields'], fullFrame = false, photos?: number): TemplateDef => ({
  id, name, group: 'History Desk', defaultDuration: dur, fields, fullFrame, photos, draw: (a: D) => draw(id, a),
});

export const TEMPLATES6: TemplateDef[] = [
  P('hd-desk-photo', 'Photo on the Desk', 4, [f('caption', 'Caption (hand-written)', 'Sarajevo, 1914')], true, 1),
  P('hd-desk-collage', 'Desk Collage + Note', 5, [f('c1', 'Caption 1', 'The car'), f('c2', 'Caption 2', 'The bridge'), f('c3', 'Caption 3', 'The café'), f('note', 'Sticky note', 'Wrong turn at 10:50')], true, 3),
  P('hd-clipping', 'Newspaper Clipping', 4.5, [f('paper', 'Newspaper', 'The Evening Chronicle'), f('headline', 'Headline', 'Archduke shot in Sarajevo'), f('stamp', 'Red stamp', 'Failed')], true),
  P('hd-map-route', 'Old Map Route', 5, [f('from', 'From', 'Vienna'), f('to', 'To', 'Sarajevo'), f('ax', 'From X (0–1)', '0.3'), f('ay', 'From Y (0–1)', '0.4'), f('bx', 'To X (0–1)', '0.7'), f('by', 'To Y (0–1)', '0.62')], true),
  P('hd-markup', 'Red Marker Circle', 4, [f('label', 'Label', 'The wrong turn'), f('x', 'Position X (0–1)', '0.5'), f('y', 'Position Y (0–1)', '0.42'), f('size', 'Size (0.05–0.3)', '0.12')]),
  P('hd-typed-caption', 'Typed Caption Box', 4, [f('text', 'Text', 'June 28, 1914 — 10:50 a.m.', true)]),
  P('hd-glitch-statement', 'Glitch Turn Statement', 3, [f('first', 'First line', 'Not just a murder…'), f('second', 'Turn (red)', 'A spark.'), f('at', 'Turn at (s)', '1.1')], true),
  P('hd-checklist', 'Self-ticking Checklist', 4.5, [f('title', 'Title', 'What went wrong'), f('i1', 'Item 1', 'No protection on the route'), f('i2', 'Item 2', 'A wrong turn'), f('i3', 'Item 3', 'The car stalls'), f('i4', 'Item 4', '')], true),
  P('hd-sticky', 'Sticky Note', 3.5, [f('text', 'Text', 'Who gave the order?'), f('x', 'Position X (0–1)', '0.75'), f('y', 'Position Y (0–1)', '0.3')]),
];
