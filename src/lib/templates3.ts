// 30 photo templates with image slots: the user chooses which images fill each
// slot (Template tab → Images). Empty slots use the image under the template,
// then the following ones. Same renderer for preview and export.
// NOTE: helpers from ./templates are only used inside draw functions (this
// module is evaluated before templates.ts finishes — no top-level use).
import type { TemplateDef, TemplateDrawArgs } from './templates';
import type { DrawSource } from './render';
import { font, wrap, rr, cover, shadowText, EASINGS, clamp01, lerp, SANS, SERIF, IMPACT, MONO, ACCENT, RED } from './templates';

type D = TemplateDrawArgs;
type Ctx = D['ctx'];
const f = (key: string, label: string, def: string, multiline = false) => ({ key, label, def, multiline });
const ph = (a: D, i: number): DrawSource | null => a.photos?.[i] ?? (i === 0 ? a.curr : i === 1 ? a.next || a.curr : a.photos?.[i % 2] ?? (i % 2 ? a.next || a.curr : a.curr));
const stag = (t: number, i: number, step = 0.22, len = 0.55) => clamp01((t - i * step) / len);

/** A white-bordered photo card (polaroid-ish) centred at 0,0 in the current transform. */
function photoCard(ctx: Ctx, src: DrawSource | null, w: number, h: number, s: number, opts: { border?: number; bottom?: number; filter?: string; caption?: string; tape?: boolean } = {}) {
  const b = opts.border ?? s * 0.014, bot = opts.bottom ?? b;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = s * 0.035; ctx.shadowOffsetY = s * 0.01;
  ctx.fillStyle = '#f5f1e8'; ctx.fillRect(-w / 2 - b, -h / 2 - b, w + b * 2, h + b + bot);
  ctx.restore();
  cover(ctx, src, -w / 2, -h / 2, w, h, 1, opts.filter || 'none');
  if (opts.tape) { ctx.save(); ctx.fillStyle = 'rgba(236,226,186,0.8)'; ctx.rotate(0.06); ctx.fillRect(-s * 0.06, -h / 2 - b - s * 0.025, s * 0.12, s * 0.045); ctx.restore(); }
  if (opts.caption) { ctx.fillStyle = '#2a2620'; font(ctx, 400, s * 0.03, SERIF, true); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(opts.caption, 0, h / 2 + bot / 2); }
}

function dim(ctx: Ctx, W: number, H: number, a: number) { ctx.fillStyle = `rgba(0,0,0,${a})`; ctx.fillRect(0, 0, W, H); }

function title(ctx: Ctx, text: string, x: number, y: number, px: number, color = '#fff', fam = SANS, weight = 900, align: CanvasTextAlign = 'center') {
  if (!text) return;
  ctx.save(); ctx.fillStyle = color; font(ctx, weight, px, fam); ctx.textAlign = align; ctx.textBaseline = 'middle'; shadowText(ctx, px); ctx.fillText(text, x, y); ctx.restore();
}

function draw(id: string, a: D) {
  const { ctx, W, H, inP, outP, t, tx } = a;
  const s = Math.min(W, H);
  ctx.save(); ctx.globalAlpha = outP;
  switch (id) {
    case 'ph-polaroid-trio': {
      dim(ctx, W, H, 0.55);
      const pw = s * 0.36, phh = pw * 0.85;
      const caps = [tx.cap1, tx.cap2, tx.cap3];
      for (let i = 0; i < 3; i++) {
        const p = EASINGS.back(stag(t, i));
        ctx.save(); ctx.translate(W / 2 + (i - 1) * pw * 1.05, H * 0.47 - (1 - p) * H); ctx.rotate([-0.12, 0.04, 0.14][i] * (2 - p));
        photoCard(ctx, ph(a, i), pw, phh, s, { bottom: s * 0.08, caption: caps[i], filter: 'sepia(0.25)' });
        ctx.restore();
      }
      title(ctx, tx.title, W / 2, H * 0.9, s * 0.05);
      break;
    }
    case 'ph-collage-2': case 'ph-split-diagonal': {
      ctx.fillStyle = '#0d0e12'; ctx.fillRect(0, 0, W, H);
      const e = EASINGS.easeOut(inP);
      if (id === 'ph-collage-2') {
        const g = s * 0.02, w = (W - g * 3) / 2;
        cover(ctx, ph(a, 0), g - (1 - e) * W * 0.5, g, w, H - g * 2, 1.05 + 0.02 * t);
        cover(ctx, ph(a, 1), g * 2 + w + (1 - e) * W * 0.5, g, w, H - g * 2, 1.05 + 0.02 * t);
        title(ctx, tx.title, W / 2, H * 0.1, s * 0.055);
      } else {
        ctx.save(); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W * 0.62 * e, 0); ctx.lineTo(W * 0.38 * e, H); ctx.lineTo(0, H); ctx.closePath(); ctx.clip();
        cover(ctx, ph(a, 0), 0, 0, W, H, 1.05); ctx.restore();
        ctx.save(); ctx.beginPath(); ctx.moveTo(W, 0); ctx.lineTo(W - W * 0.38 * e, 0); ctx.lineTo(W - W * 0.62 * e, H); ctx.lineTo(W, H); ctx.closePath(); ctx.clip();
        cover(ctx, ph(a, 1), 0, 0, W, H, 1.05); ctx.restore();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = s * 0.012; ctx.beginPath(); ctx.moveTo(W * 0.62, 0); ctx.lineTo(W * 0.38, H); ctx.stroke();
        const vs = EASINGS.back(clamp01((t - 0.5) / 0.4));
        ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(vs, vs); ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(0, 0, s * 0.085, 0, Math.PI * 2); ctx.fill();
        title(ctx, tx.vs || 'VS', 0, 0, s * 0.07, '#fff', IMPACT); ctx.restore();
        title(ctx, tx.left, W * 0.2, H * 0.88, s * 0.05); title(ctx, tx.right, W * 0.8, H * 0.88, s * 0.05);
      }
      break;
    }
    case 'ph-collage-3': case 'ph-collage-4': {
      ctx.fillStyle = '#f2efe9'; ctx.fillRect(0, 0, W, H);
      const g = s * 0.018;
      const cells: [number, number, number, number][] = id === 'ph-collage-3'
        ? [[g, g, W * 0.6 - g * 1.5, H - g * 2], [W * 0.6 + g * 0.5, g, W * 0.4 - g * 1.5, H / 2 - g * 1.5], [W * 0.6 + g * 0.5, H / 2 + g * 0.5, W * 0.4 - g * 1.5, H / 2 - g * 1.5]]
        : [[g, g, W / 2 - g * 1.5, H / 2 - g * 1.5], [W / 2 + g * 0.5, g, W / 2 - g * 1.5, H / 2 - g * 1.5], [g, H / 2 + g * 0.5, W / 2 - g * 1.5, H / 2 - g * 1.5], [W / 2 + g * 0.5, H / 2 + g * 0.5, W / 2 - g * 1.5, H / 2 - g * 1.5]];
      cells.forEach(([x, y, w, h], i) => {
        const p = EASINGS.back(stag(t, i, 0.15, 0.45));
        ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.scale(p, p);
        cover(ctx, ph(a, i), -w / 2, -h / 2, w, h, 1.04 + 0.015 * t); ctx.restore();
      });
      if (tx.title) { const tw = s * 0.5; ctx.fillStyle = 'rgba(0,0,0,0.72)'; ctx.fillRect(W / 2 - tw / 2, H * 0.1 - s * 0.045, tw, s * 0.09); title(ctx, tx.title, W / 2, H * 0.1, s * 0.045); }
      break;
    }
    case 'ph-filmstrip': {
      ctx.fillStyle = '#0a0a0a'; ctx.fillRect(0, 0, W, H);
      const fh = H * 0.56, fw = fh * 1.4, y = H / 2 - fh / 2, gap = s * 0.03;
      const off = W * 0.1 - t * s * 0.12 - (1 - inP) * W * 0.3;
      ctx.fillStyle = '#151515'; ctx.fillRect(0, y - s * 0.07, W, fh + s * 0.14);
      for (let x = (off % (s * 0.06)) - s * 0.06; x < W; x += s * 0.06) { ctx.fillStyle = '#e8e2d0'; rr(ctx, x, y - s * 0.055, s * 0.03, s * 0.025, s * 0.005); ctx.fill(); rr(ctx, x, y + fh + s * 0.03, s * 0.03, s * 0.025, s * 0.005); ctx.fill(); }
      for (let i = 0; i < 6; i++) cover(ctx, ph(a, i % 4), off + i * (fw + gap), y, fw, fh, 1, 'sepia(0.35) contrast(1.05)');
      title(ctx, tx.title, W / 2, H * 0.1, s * 0.045, '#f3e9cf', SERIF, 700);
      break;
    }
    case 'ph-evidence-board': {
      ctx.fillStyle = '#7a5a3a'; ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 260; i++) { const x = (i * 97.3) % W, yy = (i * 53.7) % H; ctx.fillStyle = i % 2 ? 'rgba(0,0,0,0.12)' : 'rgba(255,230,190,0.08)'; ctx.fillRect(x, yy, s * 0.008, s * 0.008); }
      const pos: [number, number, number][] = [[W * 0.24, H * 0.36, -0.08], [W * 0.72, H * 0.3, 0.07], [W * 0.5, H * 0.68, -0.03]];
      const pins = pos.map(([x, y]) => [x, y - s * 0.17] as [number, number]);
      const sp = clamp01((t - 1.0) / 0.9);
      ctx.strokeStyle = '#c1121f'; ctx.lineWidth = s * 0.006;
      ctx.beginPath(); ctx.moveTo(pins[0][0], pins[0][1]);
      const segs = [[pins[0], pins[1]], [pins[1], pins[2]], [pins[2], pins[0]]];
      segs.forEach(([p0, p1], k) => { const q = clamp01(sp * 3 - k); if (q > 0) { ctx.moveTo(p0[0], p0[1]); ctx.lineTo(lerp(p0[0], p1[0], q), lerp(p0[1], p1[1], q)); } });
      ctx.stroke();
      pos.forEach(([x, y, r], i) => {
        const p = EASINGS.back(stag(t, i, 0.25, 0.5));
        ctx.save(); ctx.translate(x, y); ctx.rotate(r); ctx.scale(p, p);
        photoCard(ctx, ph(a, i), s * 0.3, s * 0.24, s, { bottom: s * 0.05, caption: [tx.cap1, tx.cap2, tx.cap3][i] });
        ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(0, -s * 0.15, s * 0.016, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      });
      if (tx.title) { ctx.save(); ctx.translate(W * 0.82, H * 0.82); ctx.rotate(-0.06); ctx.fillStyle = '#f6e27a'; ctx.fillRect(-s * 0.16, -s * 0.06, s * 0.32, s * 0.12); ctx.fillStyle = '#222'; font(ctx, 700, s * 0.034, MONO); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(tx.title, 0, 0); ctx.restore(); }
      break;
    }
    case 'ph-phone': case 'ph-laptop': case 'ph-tv': case 'ph-cinema': {
      dim(ctx, W, H, 0.82);
      const e = EASINGS.back(inP);
      ctx.save(); ctx.translate(W / 2, H / 2 + (1 - e) * H * 0.4);
      if (id === 'ph-phone') {
        const h = H * 0.84, w = h * 0.5;
        ctx.fillStyle = '#111'; rr(ctx, -w / 2 - s * 0.015, -h / 2 - s * 0.015, w + s * 0.03, h + s * 0.03, s * 0.05); ctx.fill();
        ctx.save(); rr(ctx, -w / 2, -h / 2, w, h, s * 0.04); ctx.clip(); cover(ctx, ph(a, 0), -w / 2, -h / 2, w, h, 1.05 + 0.02 * t); ctx.restore();
        ctx.fillStyle = '#000'; rr(ctx, -w * 0.15, -h / 2 + s * 0.012, w * 0.3, s * 0.022, s * 0.011); ctx.fill();
        const np = EASINGS.back(clamp01((t - 0.8) / 0.45));
        if (tx.text) { ctx.save(); ctx.translate(0, -h / 2 + s * 0.1); ctx.scale(np, np); ctx.fillStyle = 'rgba(245,245,247,0.95)'; rr(ctx, -w * 0.45, -s * 0.045, w * 0.9, s * 0.09, s * 0.02); ctx.fill(); ctx.fillStyle = '#111'; font(ctx, 600, s * 0.025, SANS); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(tx.text.slice(0, 40), 0, 0); ctx.restore(); }
      } else if (id === 'ph-laptop') {
        const w = W * 0.66, h = w * 0.6;
        ctx.fillStyle = '#2a2d33'; rr(ctx, -w / 2 - s * 0.02, -h / 2 - s * 0.02, w + s * 0.04, h + s * 0.04, s * 0.02); ctx.fill();
        cover(ctx, ph(a, 0), -w / 2, -h / 2, w, h, 1.03 + 0.01 * t);
        ctx.fillStyle = '#9aa0a8'; ctx.beginPath(); ctx.moveTo(-w * 0.62, h / 2 + s * 0.02); ctx.lineTo(w * 0.62, h / 2 + s * 0.02); ctx.lineTo(w * 0.56, h / 2 + s * 0.06); ctx.lineTo(-w * 0.56, h / 2 + s * 0.06); ctx.fill();
        if (tx.text) title(ctx, tx.text, 0, h / 2 + s * 0.13, s * 0.04);
      } else if (id === 'ph-tv') {
        const w = W * 0.56, h = w * 0.72;
        ctx.fillStyle = '#5b3a22'; rr(ctx, -w / 2 - s * 0.06, -h / 2 - s * 0.05, w + s * 0.2, h + s * 0.1, s * 0.04); ctx.fill();
        ctx.save(); rr(ctx, -w / 2, -h / 2, w, h, s * 0.05); ctx.clip();
        cover(ctx, ph(a, 0), -w / 2, -h / 2, w, h, 1.04, 'contrast(1.1) saturate(0.7)');
        for (let y = -h / 2; y < h / 2; y += 3) { ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(-w / 2, y, w, 1); }
        const v = ctx.createRadialGradient(0, 0, w * 0.2, 0, 0, w * 0.7); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.7)'); ctx.fillStyle = v; ctx.fillRect(-w / 2, -h / 2, w, h);
        ctx.restore();
        ctx.fillStyle = '#2a1a0f'; for (let k = 0; k < 2; k++) { ctx.beginPath(); ctx.arc(w / 2 + s * 0.07, -h * 0.2 + k * s * 0.09, s * 0.025, 0, Math.PI * 2); ctx.fill(); }
        if (tx.text) title(ctx, tx.text, 0, h / 2 + s * 0.1, s * 0.04, '#f3e9cf', SERIF, 700);
      } else {
        ctx.restore(); ctx.save();
        ctx.fillStyle = '#050505'; ctx.fillRect(0, 0, W, H);
        const w = W * 0.76, h = w * 0.42, y = H * 0.38;
        const glow = ctx.createRadialGradient(W / 2, y, w * 0.1, W / 2, y, w * 0.8); glow.addColorStop(0, 'rgba(120,140,200,0.25)'); glow.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
        cover(ctx, ph(a, 0), W / 2 - w / 2, y - h / 2, w, h, 1.02 + 0.01 * t);
        ctx.fillStyle = '#000';
        for (let r = 0; r < 3; r++) for (let x = -1; x < 22; x++) { ctx.beginPath(); ctx.arc(x * W / 20 + (r % 2) * W / 40, H * (0.8 + r * 0.08), s * 0.05, Math.PI, 0); ctx.fill(); ctx.fillRect(x * W / 20 + (r % 2) * W / 40 - s * 0.05, H * (0.8 + r * 0.08), s * 0.1, s * 0.08); }
        if (tx.text) title(ctx, tx.text, W / 2, H * 0.7, s * 0.045, '#e8e8f0', SERIF, 700);
      }
      ctx.restore();
      break;
    }
    case 'ph-magazine': {
      cover(ctx, ph(a, 0), 0, 0, W, H, 1.06 - 0.02 * a.p);
      const g = ctx.createLinearGradient(0, H * 0.5, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.75)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const e = EASINGS.easeOut(inP);
      ctx.globalAlpha = outP * e;
      title(ctx, (tx.mast || 'CHRONICLE').toUpperCase(), W / 2, H * 0.12, s * 0.14, '#fff', SERIF, 900);
      ctx.fillStyle = RED; ctx.fillRect(W * 0.06, H * 0.7, s * 0.012, s * 0.16);
      title(ctx, tx.headline, W * 0.08, H * 0.74, s * 0.06, '#fff', SANS, 900, 'left');
      title(ctx, tx.sub, W * 0.08, H * 0.82, s * 0.032, '#f1d38a', SANS, 600, 'left');
      title(ctx, tx.issue, W * 0.94, H * 0.06, s * 0.022, '#fff', SANS, 600, 'right');
      break;
    }
    case 'ph-newspaper-photo': {
      dim(ctx, W, H, 0.7);
      const e = EASINGS.back(inP);
      ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(lerp(1.2, -0.03, e)); ctx.scale(e, e);
      const w = s * 1.0, h = s * 0.82;
      ctx.fillStyle = '#efe8d8'; ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.fillStyle = '#1b1a17'; font(ctx, 900, s * 0.06, SERIF); ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(tx.paper || 'THE DAILY CHRONICLE', 0, -h / 2 + s * 0.025);
      ctx.fillRect(-w * 0.46, -h / 2 + s * 0.1, w * 0.92, s * 0.004);
      font(ctx, 900, s * 0.05, SERIF); wrap(ctx, tx.headline, w * 0.9).slice(0, 2).forEach((l, i) => ctx.fillText(l, 0, -h / 2 + s * 0.12 + i * s * 0.055));
      cover(ctx, ph(a, 0), -w * 0.46, -h / 2 + s * 0.25, w * 0.5, h * 0.62, 1, 'grayscale(1) contrast(1.15)');
      ctx.fillStyle = 'rgba(30,28,24,0.55)';
      for (let k = 0; k < 14; k++) ctx.fillRect(w * 0.08, -h / 2 + s * 0.26 + k * s * 0.036, w * (0.36 - (k % 4 === 3 ? 0.12 : 0)), s * 0.012);
      ctx.restore();
      break;
    }
    case 'ph-circle-profile': case 'ph-id-card': {
      const e = EASINGS.back(inP);
      if (id === 'ph-circle-profile') {
        const r = s * 0.13, cx = W * 0.14, cy = H * 0.74;
        ctx.save(); ctx.translate(cx, cy); ctx.scale(e, e);
        ctx.fillStyle = ACCENT; ctx.beginPath(); ctx.arc(0, 0, r + s * 0.01, 0, Math.PI * 2); ctx.fill();
        ctx.save(); ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.clip(); cover(ctx, ph(a, 0), -r, -r, r * 2, r * 2, 1.1); ctx.restore();
        ctx.restore();
        const tp = EASINGS.easeOut(clamp01((t - 0.3) / 0.5));
        ctx.save(); ctx.beginPath(); ctx.rect(cx + r + s * 0.02, 0, W, H); ctx.clip();
        const ox = (1 - tp) * -s * 0.6;
        ctx.fillStyle = 'rgba(10,10,14,0.85)'; rr(ctx, cx + r + s * 0.02 + ox, cy - s * 0.07, s * 0.62, s * 0.14, s * 0.02); ctx.fill();
        title(ctx, tx.name, cx + r + s * 0.05 + ox, cy - s * 0.025, s * 0.045, '#fff', SANS, 800, 'left');
        title(ctx, tx.role, cx + r + s * 0.05 + ox, cy + s * 0.035, s * 0.028, ACCENT, SANS, 600, 'left');
        ctx.restore();
      } else {
        dim(ctx, W, H, 0.6);
        ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(lerp(-0.5, -0.04, e)); ctx.scale(e, e);
        const w = s * 0.86, h = s * 0.52;
        ctx.fillStyle = '#eef1f5'; rr(ctx, -w / 2, -h / 2, w, h, s * 0.03); ctx.fill();
        ctx.fillStyle = '#1f4e8c'; rr(ctx, -w / 2, -h / 2, w, s * 0.09, s * 0.03); ctx.fill(); ctx.fillRect(-w / 2, -h / 2 + s * 0.05, w, s * 0.04);
        title(ctx, tx.org || 'IDENTIFICATION', 0, -h / 2 + s * 0.045, s * 0.036, '#fff', SANS, 800);
        cover(ctx, ph(a, 0), -w / 2 + s * 0.04, -h / 2 + s * 0.12, s * 0.26, s * 0.33, 1, 'saturate(0.85)');
        title(ctx, tx.name, -w / 2 + s * 0.34, -h / 2 + s * 0.17, s * 0.045, '#111', SANS, 800, 'left');
        title(ctx, tx.role, -w / 2 + s * 0.34, -h / 2 + s * 0.24, s * 0.03, '#445', SANS, 600, 'left');
        title(ctx, tx.detail, -w / 2 + s * 0.34, -h / 2 + s * 0.31, s * 0.026, '#445', MONO, 600, 'left');
        ctx.fillStyle = '#111'; for (let k = 0; k < 30; k++) ctx.fillRect(-w / 2 + s * 0.34 + k * s * 0.012, h / 2 - s * 0.1, (k * 7) % 3 + 1, s * 0.06);
        ctx.restore();
      }
      break;
    }
    case 'ph-wanted': {
      dim(ctx, W, H, 0.65);
      const e = EASINGS.back(inP);
      ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(0.03); ctx.scale(e, e);
      const w = s * 0.62, h = s * 0.9;
      ctx.fillStyle = '#e6d3a8'; ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.strokeStyle = '#5a3d1e'; ctx.lineWidth = s * 0.006; ctx.strokeRect(-w / 2 + s * 0.02, -h / 2 + s * 0.02, w - s * 0.04, h - s * 0.04);
      title(ctx, tx.head || 'WANTED', 0, -h / 2 + s * 0.1, s * 0.11, '#3b2510', SERIF, 900);
      cover(ctx, ph(a, 0), -w * 0.38, -h / 2 + s * 0.18, w * 0.76, h * 0.45, 1, 'sepia(0.7) contrast(1.1)');
      title(ctx, tx.name, 0, h * 0.2, s * 0.05, '#3b2510', SERIF, 800);
      title(ctx, tx.reward, 0, h * 0.32, s * 0.045, '#7a1b0c', SERIF, 900);
      ctx.restore();
      break;
    }
    case 'ph-case-file': {
      ctx.fillStyle = '#1a1714'; ctx.fillRect(0, 0, W, H);
      const e = EASINGS.easeOut(inP);
      ctx.save(); ctx.translate(W / 2, H / 2 + (1 - e) * H * 0.5); ctx.rotate(-0.025);
      const w = s * 1.1, h = s * 0.74;
      ctx.fillStyle = '#c9a46a'; rr(ctx, -w / 2, -h / 2, w, h, s * 0.015); ctx.fill();
      ctx.fillStyle = '#b48f55'; rr(ctx, -w / 2 + s * 0.04, -h / 2 - s * 0.05, s * 0.26, s * 0.07, s * 0.012); ctx.fill();
      title(ctx, tx.head || 'CASE FILE', -w / 2 + s * 0.17, -h / 2 - s * 0.015, s * 0.03, '#3a2a12', MONO, 800);
      ctx.fillStyle = '#f4f1ea'; ctx.fillRect(-w / 2 + s * 0.05, -h / 2 + s * 0.05, w * 0.92, h * 0.86);
      ctx.save(); ctx.translate(-w / 2 + s * 0.24, -h / 2 + s * 0.27); ctx.rotate(-0.05); photoCard(ctx, ph(a, 0), s * 0.3, s * 0.34, s, { filter: 'grayscale(1) contrast(1.1)' });
      ctx.fillStyle = '#888'; ctx.fillRect(-s * 0.02, -s * 0.2, s * 0.04, s * 0.05); ctx.restore();
      ctx.fillStyle = '#1d1d1d'; font(ctx, 600, s * 0.03, MONO); ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      const body = (tx.body || '').slice(0, Math.floor(clamp01((t - 0.5) / 2.2) * 400));
      wrap(ctx, body, w * 0.5).slice(0, 8).forEach((l, i) => ctx.fillText(l, -w / 2 + s * 0.45, -h / 2 + s * 0.1 + i * s * 0.045));
      const sp = EASINGS.back(clamp01((t - 2.4) / 0.35));
      if (sp > 0) { ctx.save(); ctx.translate(w * 0.28, h * 0.28); ctx.rotate(-0.2); ctx.scale(2 - sp, 2 - sp); ctx.globalAlpha = outP * sp * 0.85; ctx.strokeStyle = RED; ctx.lineWidth = s * 0.008; ctx.strokeRect(-s * 0.17, -s * 0.045, s * 0.34, s * 0.09); title(ctx, tx.stamp || 'CLASSIFIED', 0, 0, s * 0.05, RED, IMPACT, 900); ctx.restore(); }
      ctx.restore();
      break;
    }
    case 'ph-before-after-slider': {
      const sp = 0.5 + 0.38 * Math.sin(Math.min(t, 3.2) * 1.6 - 0.6);
      cover(ctx, ph(a, 1), 0, 0, W, H, 1.03);
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W * sp, H); ctx.clip(); cover(ctx, ph(a, 0), 0, 0, W, H, 1.03, tx.mono === 'yes' ? 'grayscale(1)' : 'none'); ctx.restore();
      ctx.fillStyle = '#fff'; ctx.fillRect(W * sp - s * 0.004, 0, s * 0.008, H);
      ctx.beginPath(); ctx.arc(W * sp, H / 2, s * 0.04, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#111'; font(ctx, 900, s * 0.03, SANS); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('‹ ›', W * sp, H / 2);
      const lb = (txt: string, x: number, al: CanvasTextAlign) => { ctx.fillStyle = 'rgba(0,0,0,0.6)'; font(ctx, 800, s * 0.034, SANS); const tw = ctx.measureText(txt).width + s * 0.04; rr(ctx, al === 'left' ? x : x - tw, H * 0.06, tw, s * 0.06, s * 0.012); ctx.fill(); ctx.fillStyle = '#fff'; ctx.textAlign = al; ctx.fillText(txt, al === 'left' ? x + s * 0.02 : x - s * 0.02, H * 0.06 + s * 0.03); };
      lb(tx.before || 'BEFORE', W * 0.04, 'left'); lb(tx.after || 'AFTER', W * 0.96, 'right');
      break;
    }
    case 'ph-pip': {
      const e = EASINGS.back(inP);
      const w = W * 0.34, h = w * (H / W), x = W - w - s * 0.04, y = s * 0.05;
      ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.scale(e, e);
      ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = s * 0.03; ctx.fillStyle = '#fff'; rr(ctx, -w / 2 - s * 0.006, -h / 2 - s * 0.006, w + s * 0.012, h + s * 0.012, s * 0.016); ctx.fill(); ctx.shadowBlur = 0;
      ctx.save(); rr(ctx, -w / 2, -h / 2, w, h, s * 0.012); ctx.clip(); cover(ctx, ph(a, 1), -w / 2, -h / 2, w, h, 1.04 + 0.02 * t); ctx.restore();
      if (tx.label) { ctx.fillStyle = RED; font(ctx, 800, s * 0.024, SANS); const tw = ctx.measureText(tx.label).width + s * 0.03; rr(ctx, -w / 2 + s * 0.012, h / 2 - s * 0.052, tw, s * 0.04, s * 0.008); ctx.fill(); ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(tx.label, -w / 2 + s * 0.027, h / 2 - s * 0.032); }
      ctx.restore();
      break;
    }
    case 'ph-torn-paper': case 'ph-vintage-postcard': case 'ph-frame-gold': case 'ph-instant-develop': {
      dim(ctx, W, H, id === 'ph-frame-gold' ? 0.88 : 0.55);
      const e = EASINGS.back(inP);
      ctx.save(); ctx.translate(W / 2, H * 0.47); ctx.scale(e, e);
      if (id === 'ph-torn-paper') {
        const w = s * 0.9, h = s * 0.62;
        ctx.rotate(-0.03);
        ctx.fillStyle = '#f3efe4'; ctx.beginPath(); ctx.moveTo(-w / 2, -h / 2);
        for (let x = -w / 2; x <= w / 2; x += s * 0.02) ctx.lineTo(x, -h / 2 + ((x * 7.3) % 1) * s * 0.012 + Math.sin(x * 0.11) * s * 0.008);
        ctx.lineTo(w / 2, h / 2 + s * 0.09);
        for (let x = w / 2; x >= -w / 2; x -= s * 0.02) ctx.lineTo(x, h / 2 + s * 0.09 + Math.sin(x * 0.17) * s * 0.01);
        ctx.closePath(); ctx.fill();
        cover(ctx, ph(a, 0), -w / 2 + s * 0.03, -h / 2 + s * 0.03, w - s * 0.06, h - s * 0.03, 1, 'sepia(0.2)');
        ctx.fillStyle = '#1d3b8a'; font(ctx, 400, s * 0.045, '"Segoe Print", "Comic Sans MS", cursive'); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const shown = (tx.caption || '').slice(0, Math.floor(clamp01((t - 0.5) / 1.6) * 60)); ctx.fillText(shown, 0, h / 2 + s * 0.045);
      } else if (id === 'ph-vintage-postcard') {
        const w = s * 1.02, h = s * 0.66;
        ctx.rotate(0.02); ctx.fillStyle = '#efe4cc'; ctx.fillRect(-w / 2, -h / 2, w, h);
        cover(ctx, ph(a, 0), -w / 2 + s * 0.03, -h / 2 + s * 0.03, w * 0.55, h - s * 0.06, 1, 'sepia(0.45) saturate(1.2)');
        ctx.fillStyle = '#b23a2a'; ctx.fillRect(w / 2 - s * 0.15, -h / 2 + s * 0.04, s * 0.1, s * 0.12);
        ctx.strokeStyle = '#7a6a50'; ctx.lineWidth = 1; for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(w * 0.1, -h * 0.05 + k * s * 0.06); ctx.lineTo(w * 0.45, -h * 0.05 + k * s * 0.06); ctx.stroke(); }
        title(ctx, tx.title || 'Greetings from', w * 0.27, -h * 0.25, s * 0.042, '#4a3b28', SERIF, 700);
        ctx.fillStyle = '#4a3b28'; font(ctx, 400, s * 0.03, '"Segoe Print", "Comic Sans MS", cursive'); ctx.textAlign = 'left'; ctx.textBaseline = 'top';
        wrap(ctx, tx.caption || '', w * 0.34).slice(0, 4).forEach((l, i) => ctx.fillText(l, w * 0.1, -h * 0.05 + i * s * 0.06 - s * 0.045));
      } else if (id === 'ph-frame-gold') {
        const w = s * 0.78, h = s * 0.58;
        const g = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2); g.addColorStop(0, '#8a6a22'); g.addColorStop(0.5, '#f2d27a'); g.addColorStop(1, '#7a5a1a');
        ctx.fillStyle = g; ctx.fillRect(-w / 2 - s * 0.06, -h / 2 - s * 0.06, w + s * 0.12, h + s * 0.12);
        ctx.fillStyle = '#2a1e0b'; ctx.fillRect(-w / 2 - s * 0.012, -h / 2 - s * 0.012, w + s * 0.024, h + s * 0.024);
        cover(ctx, ph(a, 0), -w / 2, -h / 2, w, h, 1 + 0.01 * t);
        const spot = ctx.createRadialGradient(0, -h, 0, 0, 0, w); spot.addColorStop(0, 'rgba(255,240,200,0.15)'); spot.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = spot; ctx.fillRect(-w, -h, w * 2, h * 2);
        ctx.fillStyle = '#c9a44a'; ctx.fillRect(-s * 0.18, h / 2 + s * 0.1, s * 0.36, s * 0.07);
        title(ctx, tx.title, 0, h / 2 + s * 0.135, s * 0.03, '#2a1e0b', SERIF, 700);
      } else {
        const w = s * 0.55, h = w;
        ctx.rotate(-0.04);
        photoCard(ctx, null, w, h, s, { border: s * 0.025, bottom: s * 0.13 });
        const dev = clamp01((t - 0.3) / 2.2);
        cover(ctx, ph(a, 0), -w / 2, -h / 2, w, h, 1, `brightness(${lerp(3, 1, dev)}) saturate(${dev}) contrast(${lerp(0.4, 1, dev)})`);
        ctx.fillStyle = '#2b2b2b'; font(ctx, 400, s * 0.035, '"Segoe Print", "Comic Sans MS", cursive'); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(tx.caption || '', 0, h / 2 + s * 0.075);
      }
      ctx.restore();
      break;
    }
    case 'ph-stack-cards': {
      dim(ctx, W, H, 0.6);
      for (let i = 2; i >= 0; i--) {
        const p = EASINGS.back(stag(t, 2 - i, 0.25, 0.5));
        const fan = EASINGS.easeOut(clamp01((t - 1.1) / 0.6));
        ctx.save(); ctx.translate(W / 2 + (i - 1) * fan * s * 0.32, H / 2 + (1 - p) * H * 0.7); ctx.rotate((i - 1) * (0.05 + fan * 0.1));
        photoCard(ctx, ph(a, i), s * 0.46, s * 0.34, s, { border: s * 0.012 });
        ctx.restore();
      }
      title(ctx, tx.title, W / 2, H * 0.1, s * 0.05);
      break;
    }
    case 'ph-zoom-detail': {
      cover(ctx, ph(a, 0), 0, 0, W, H, 1.02);
      const x = parseFloat(tx.x) || 0.6, y = parseFloat(tx.y) || 0.45;
      const e = EASINGS.back(clamp01((t - 0.3) / 0.6)), r = s * 0.2 * e;
      const cx = W * 0.25 + (x > 0.5 ? 0 : W * 0.5), cy = H * 0.42;
      ctx.strokeStyle = '#fff'; ctx.lineWidth = s * 0.004; ctx.setLineDash([s * 0.01, s * 0.008]);
      ctx.beginPath(); ctx.arc(W * x, H * y, s * 0.06 * e, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.moveTo(W * x, H * y); ctx.lineTo(cx, cy); ctx.stroke(); ctx.setLineDash([]);
      if (r > 1) {
        ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
        const z = 3.2; const src = ph(a, 0);
        ctx.translate(cx - W * x * z, cy - H * y * z); ctx.scale(z, z); cover(ctx, src, 0, 0, W, H, 1.02); ctx.restore();
        ctx.lineWidth = s * 0.01; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
      }
      if (tx.label) title(ctx, tx.label, cx, cy + s * 0.25, s * 0.04);
      break;
    }
    case 'ph-map-photo': {
      const e = EASINGS.back(inP);
      const x = W * 0.68, y = H * 0.4;
      ctx.save(); ctx.translate(x, y); ctx.scale(e, e);
      photoCard(ctx, ph(a, 0), s * 0.34, s * 0.26, s, { bottom: s * 0.07, caption: tx.label });
      ctx.fillStyle = RED; ctx.beginPath(); ctx.moveTo(0, s * 0.24); ctx.arc(0, s * 0.2, s * 0.03, Math.PI * 0.85, Math.PI * 0.15, false); ctx.closePath(); ctx.fill();
      ctx.restore();
      if (tx.sub) title(ctx, tx.sub, x, y + s * 0.32, s * 0.03, '#fff', SANS, 600);
      break;
    }
    case 'ph-timeline-photos': {
      dim(ctx, W, H, 0.7);
      const years = (tx.years || '').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 3);
      const lp = EASINGS.easeOut(clamp01(t / 0.8));
      ctx.fillStyle = ACCENT; ctx.fillRect(W * 0.08, H * 0.7, W * 0.84 * lp, s * 0.008);
      for (let i = 0; i < 3; i++) {
        const p = EASINGS.back(stag(t, i, 0.35, 0.5)), x = W * (0.22 + i * 0.28);
        ctx.save(); ctx.translate(x, H * 0.42 + (1 - p) * s * 0.3); ctx.globalAlpha = outP * clamp01(p * 1.5);
        photoCard(ctx, ph(a, i), s * 0.3, s * 0.22, s); ctx.restore();
        ctx.fillStyle = ACCENT; ctx.beginPath(); ctx.arc(x, H * 0.7 + s * 0.004, s * 0.016 * p, 0, Math.PI * 2); ctx.fill();
        title(ctx, years[i] || '', x, H * 0.78, s * 0.04, '#fff', SERIF, 700);
      }
      title(ctx, tx.title, W / 2, H * 0.1, s * 0.05);
      break;
    }
    case 'ph-social-post': {
      dim(ctx, W, H, 0.55);
      const e = EASINGS.back(inP);
      ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(e, e);
      const w = s * 0.62, h = s * 0.84;
      ctx.fillStyle = '#fff'; rr(ctx, -w / 2, -h / 2, w, h, s * 0.025); ctx.fill();
      ctx.fillStyle = '#ddd'; ctx.beginPath(); ctx.arc(-w / 2 + s * 0.05, -h / 2 + s * 0.05, s * 0.025, 0, Math.PI * 2); ctx.fill();
      title(ctx, tx.user || '@storyteller', -w / 2 + s * 0.09, -h / 2 + s * 0.05, s * 0.026, '#111', SANS, 700, 'left');
      cover(ctx, ph(a, 0), -w / 2, -h / 2 + s * 0.1, w, w, 1.02);
      const lp = EASINGS.back(clamp01((t - 1.0) / 0.4));
      ctx.save(); ctx.translate(-w / 2 + s * 0.05, -h / 2 + s * 0.1 + w + s * 0.045); ctx.scale(lp, lp); ctx.fillStyle = '#e0245e'; font(ctx, 900, s * 0.045, SANS); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('♥', 0, 0); ctx.restore();
      const n = Math.round(clamp01((t - 1.0) / 1.5) * (parseInt(tx.likes, 10) || 12400));
      title(ctx, n.toLocaleString() + ' likes', -w / 2 + s * 0.09, -h / 2 + s * 0.1 + w + s * 0.045, s * 0.026, '#111', SANS, 700, 'left');
      ctx.fillStyle = '#333'; font(ctx, 400, s * 0.024, SANS); ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      wrap(ctx, tx.text || '', w - s * 0.06).slice(0, 2).forEach((l, i) => ctx.fillText(l, -w / 2 + s * 0.03, -h / 2 + s * 0.1 + w + s * 0.08 + i * s * 0.032));
      ctx.restore();
      break;
    }
    case 'ph-mosaic': {
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
      const cols = 3, rows = 3, cw = W / cols, chh = H / rows;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const k = r * cols + c, p = EASINGS.easeOut(clamp01((t - ((k * 5) % 9) * 0.07) / 0.4));
        ctx.save(); ctx.translate(c * cw + cw / 2, r * chh + chh / 2); ctx.scale(1, p);
        cover(ctx, ph(a, k % 3), -cw / 2 + 2, -chh / 2 + 2, cw - 4, chh - 4, 1.05); ctx.restore();
      }
      if (tx.title) { ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(0, H * 0.42, W, H * 0.16); title(ctx, tx.title, W / 2, H / 2, s * 0.07, '#fff', IMPACT); }
      break;
    }
    case 'ph-iris-reveal': {
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
      const r = EASINGS.easeInOut(clamp01(t / 1.1)) * Math.hypot(W, H) * 0.55;
      ctx.save(); ctx.beginPath(); ctx.arc(W / 2, H / 2, Math.max(1, r), 0, Math.PI * 2); ctx.clip(); cover(ctx, ph(a, 0), 0, 0, W, H, 1.12 - 0.06 * a.p); ctx.restore();
      ctx.globalAlpha = outP * clamp01((t - 0.9) / 0.5);
      title(ctx, tx.title, W / 2, H * 0.82, s * 0.07, '#fff', SERIF, 800);
      title(ctx, tx.sub, W / 2, H * 0.9, s * 0.032, ACCENT, SANS, 600);
      break;
    }
    case 'ph-split-3-vertical': {
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
      const ch = H / 3;
      for (let i = 0; i < 3; i++) { const p = EASINGS.easeOut(stag(t, i, 0.2, 0.5)); cover(ctx, ph(a, i), (i % 2 ? 1 : -1) * (1 - p) * W, i * ch + 2, W, ch - 4, 1.04 + 0.02 * t); }
      if (tx.title) { ctx.fillStyle = 'rgba(0,0,0,0.6)'; rr(ctx, W / 2 - s * 0.3, H / 2 - s * 0.05, s * 0.6, s * 0.1, s * 0.02); ctx.fill(); title(ctx, tx.title, W / 2, H / 2, s * 0.05); }
      break;
    }
    case 'ph-scrapbook': {
      ctx.fillStyle = '#e9dfc9'; ctx.fillRect(0, 0, W, H);
      const spots: [number, number, number, number][] = [[0.27, 0.36, -0.1, 0.34], [0.7, 0.32, 0.08, 0.3], [0.5, 0.72, 0.03, 0.32]];
      spots.forEach(([x, y, r, sz], i) => {
        const p = EASINGS.back(stag(t, i, 0.3, 0.45));
        ctx.save(); ctx.translate(W * x, H * y); ctx.rotate(r); ctx.scale(p, p);
        photoCard(ctx, ph(a, i), s * sz, s * sz * 0.75, s, { tape: true, filter: 'sepia(0.3)' }); ctx.restore();
      });
      ctx.save(); ctx.translate(W * 0.13, H * 0.85); ctx.rotate(-0.05); ctx.fillStyle = '#7a2d1f'; font(ctx, 400, s * 0.05, '"Segoe Print", "Comic Sans MS", cursive'); ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText((tx.title || '').slice(0, Math.floor(clamp01((t - 0.9) / 1.2) * 40)), 0, 0); ctx.restore();
      break;
    }
    case 'ph-hero-title': {
      cover(ctx, ph(a, 0), 0, 0, W, H, 1.15 - 0.1 * EASINGS.easeOut(a.p), 'brightness(0.75)');
      const e = EASINGS.easeOut(inP);
      ctx.save(); ctx.beginPath(); ctx.rect(0, H * 0.42, W, H * 0.2); ctx.clip();
      title(ctx, (tx.title || '').toUpperCase(), W / 2, H * 0.52 + (1 - e) * s * 0.15, s * 0.11, '#fff', IMPACT);
      ctx.restore();
      ctx.fillStyle = ACCENT; ctx.fillRect(W / 2 - s * 0.15 * e, H * 0.62, s * 0.3 * e, s * 0.006);
      title(ctx, tx.sub, W / 2, H * 0.67, s * 0.032, '#eee', SANS, 600);
      break;
    }
  }
  ctx.restore();
}

const P = (id: string, name: string, photos: number, dur: number, fields: ReturnType<typeof f>[], fullFrame = true): TemplateDef =>
  ({ id, name, group: 'Photo Templates', defaultDuration: dur, fields, fullFrame, photos, draw: (a) => draw(id, a) });

export const TEMPLATES3: TemplateDef[] = [
  P('ph-polaroid-trio', 'Polaroid Trio', 3, 5, [f('title', 'Title', 'Summer of 1987'), f('cap1', 'Caption 1', 'The house'), f('cap2', 'Caption 2', 'The lake'), f('cap3', 'Caption 3', 'The last day')]),
  P('ph-collage-2', 'Side by Side', 2, 4.5, [f('title', 'Title', 'Two sides of the story')]),
  P('ph-collage-3', 'Collage ×3', 3, 4.5, [f('title', 'Title', 'Where it all began')]),
  P('ph-collage-4', 'Grid ×4', 4, 4.5, [f('title', 'Title', '')]),
  P('ph-split-diagonal', 'Diagonal VS', 2, 4.5, [f('left', 'Left name', 'BEFORE'), f('right', 'Right name', 'AFTER'), f('vs', 'Middle', 'VS')]),
  P('ph-filmstrip', 'Film Strip', 4, 5, [f('title', 'Title', 'Reel 1 · 1962')]),
  P('ph-evidence-board', 'Evidence Board', 3, 6, [f('title', 'Note', 'WHO WAS THERE?'), f('cap1', 'Photo 1 caption', 'Suspect A'), f('cap2', 'Photo 2 caption', 'The car'), f('cap3', 'Photo 3 caption', 'Scene')]),
  P('ph-phone', 'Phone Screen', 1, 4.5, [f('text', 'Notification', 'New message: “Where are you?”')]),
  P('ph-laptop', 'Laptop Screen', 1, 4.5, [f('text', 'Caption', 'The files were still open')]),
  P('ph-tv', 'Retro TV', 1, 4.5, [f('text', 'Caption', 'Evening broadcast · 1979')]),
  P('ph-cinema', 'Cinema Screen', 1, 5, [f('text', 'Caption', 'Now showing')]),
  P('ph-magazine', 'Magazine Cover', 1, 4.5, [f('mast', 'Masthead', 'CHRONICLE'), f('headline', 'Headline', 'The Untold Story'), f('sub', 'Sub-headline', 'What really happened that night'), f('issue', 'Issue', 'ISSUE 12 · 1984')]),
  P('ph-newspaper-photo', 'Newspaper Photo Page', 1, 5, [f('paper', 'Paper', 'THE DAILY CHRONICLE'), f('headline', 'Headline', 'LOCAL MAN VANISHES WITHOUT A TRACE')]),
  P('ph-circle-profile', 'Profile Circle', 1, 5, [f('name', 'Name', 'ELENA MARSH'), f('role', 'Role', 'Lead investigator')], false),
  P('ph-id-card', 'ID Card', 1, 4.5, [f('org', 'Organisation', 'CITY POLICE DEPT'), f('name', 'Name', 'JOHN DOE'), f('role', 'Role', 'Detective'), f('detail', 'Detail', 'ID 4471-09 · 1986')]),
  P('ph-wanted', 'Wanted Poster', 1, 5, [f('head', 'Heading', 'WANTED'), f('name', 'Name', 'JESSE MORROW'), f('reward', 'Reward', '$5,000 REWARD')]),
  P('ph-case-file', 'Case File Folder', 1, 6, [f('head', 'Tab', 'CASE #1187'), f('body', 'Notes', 'Subject last seen 11:40 PM leaving the station. Vehicle found abandoned two days later. No witnesses.', true), f('stamp', 'Stamp', 'CLASSIFIED')]),
  P('ph-before-after-slider', 'Before / After Slider', 2, 5, [f('before', 'Left label', 'THEN'), f('after', 'Right label', 'NOW'), f('mono', 'Left in black & white (yes/no)', 'yes')]),
  P('ph-pip', 'Picture in Picture', 1, 5, [f('label', 'Label', 'LIVE')], false),
  P('ph-torn-paper', 'Torn Paper Photo', 1, 5, [f('caption', 'Handwritten caption', 'the last photo of us')]),
  P('ph-vintage-postcard', 'Vintage Postcard', 1, 5, [f('title', 'Title', 'Greetings from'), f('caption', 'Message', 'Arrived safely. The sea is beautiful. Wish you were here.', true)]),
  P('ph-frame-gold', 'Museum Frame', 1, 5, [f('title', 'Plaque', 'Portrait, circa 1890')]),
  P('ph-instant-develop', 'Instant Photo Develop', 1, 5, [f('caption', 'Caption', 'June 1979')]),
  P('ph-stack-cards', 'Photo Fan', 3, 5, [f('title', 'Title', 'Three clues')]),
  P('ph-zoom-detail', 'Zoom Detail Circle', 1, 5, [f('label', 'Label', 'Look at the window'), f('x', 'Detail X (0–1)', '0.62'), f('y', 'Detail Y (0–1)', '0.4')]),
  P('ph-map-photo', 'Location Photo Pin', 1, 4.5, [f('label', 'Place', 'Cairo, Egypt'), f('sub', 'Detail', '30.04° N, 31.24° E')], false),
  P('ph-timeline-photos', 'Photo Timeline', 3, 6, [f('title', 'Title', 'How it unfolded'), f('years', 'Years (comma separated)', '1961, 1974, 1989')]),
  P('ph-social-post', 'Social Post', 1, 5, [f('user', 'User', '@storyteller'), f('text', 'Post text', 'Nobody believed this photo was real…'), f('likes', 'Likes', '12400')]),
  P('ph-mosaic', 'Photo Mosaic', 3, 4.5, [f('title', 'Title', 'THE WHOLE STORY')]),
  P('ph-iris-reveal', 'Iris Reveal', 1, 4.5, [f('title', 'Title', 'The Lighthouse'), f('sub', 'Subtitle', 'Scotland · 1900')]),
  P('ph-split-3-vertical', 'Three Rows', 3, 4.5, [f('title', 'Title', '')]),
  P('ph-scrapbook', 'Scrapbook Page', 3, 5.5, [f('title', 'Handwritten title', 'our first road trip')]),
  P('ph-hero-title', 'Hero Photo Title', 1, 4.5, [f('title', 'Title', 'The Last Expedition'), f('sub', 'Subtitle', 'A true story')]),
];
