// Whole-frame film & camera effects for documentary styles: scratches, dust,
// flicker, gate weave, light leaks, VHS, glow, burnt edges, frames and
// camera stamps. Deterministic per frame (24 fps "film clock") so the live
// preview and the exported MP4 match exactly. CPU-light: no per-pixel loops.
import { FilmFx } from '../types';
import { rng } from './text';

type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export const NO_FILM: FilmFx = {
  scratches: 0, dust: 0, flicker: 0, weave: 0, lightLeak: 0, vhs: 0, letterbox: 0, frame: 'none', stamp: 'none', glow: 0, burn: 0,
};

export function hasFilm(f?: FilmFx): boolean {
  if (!f) return false;
  return f.scratches > 0 || f.dust > 0 || f.flicker > 0 || f.weave > 0 || f.lightLeak > 0 || f.vhs > 0 || f.letterbox > 0
    || f.frame !== 'none' || f.stamp !== 'none' || f.glow > 0 || f.burn > 0;
}

const fr = (t: number) => Math.floor(t * 24);

/** Gate weave: tiny frame jitter (fraction of width/height). */
export function weaveOffset(time: number, amt: number): { dx: number; dy: number } {
  if (amt <= 0) return { dx: 0, dy: 0 };
  const r = rng(fr(time) * 7919 + 13);
  return { dx: (r() - 0.5) * 0.004 * amt, dy: (r() - 0.5) * 0.007 * amt };
}

function newCanvas(w: number, h: number): OffscreenCanvas | HTMLCanvasElement {
  return typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
}

let scanCache: { key: string; pat: CanvasPattern | null } = { key: '', pat: null };
function scanPattern(ctx: Ctx2D, h: number): CanvasPattern | null {
  const step = Math.max(2, Math.round(h / 270));
  const key = String(step);
  if (scanCache.key === key && scanCache.pat) return scanCache.pat;
  const c = newCanvas(1, step * 2);
  const g = (c as any).getContext('2d') as Ctx2D;
  g.fillStyle = 'rgba(0,0,0,0.55)';
  g.fillRect(0, step, 1, step);
  scanCache = { key, pat: ctx.createPattern(c as any, 'repeat') };
  return scanCache.pat;
}

let glowBuf: OffscreenCanvas | HTMLCanvasElement | null = null;

/** Effects that sit on the picture (before templates/captions). */
export function drawFilmFx(ctx: Ctx2D, time: number, W: number, H: number, f: FilmFx): void {
  const S = Math.min(W, H);
  const frame = fr(time);
  const r = rng(frame * 2654435 + 97);

  // Glow / bloom: blurred, downscaled copy screened back on top.
  if (f.glow > 0) {
    const gw = Math.max(16, Math.round(W / 6)), gh = Math.max(9, Math.round(H / 6));
    if (!glowBuf || (glowBuf as any).width !== gw || (glowBuf as any).height !== gh) glowBuf = newCanvas(gw, gh);
    const g = (glowBuf as any).getContext('2d') as Ctx2D;
    g.filter = 'blur(2px) brightness(1.1)';
    g.drawImage((ctx as any).canvas, 0, 0, gw, gh);
    g.filter = 'none';
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.45 * f.glow;
    ctx.drawImage(glowBuf as any, 0, 0, W, H);
    ctx.restore();
  }

  // Light leak: warm glow drifting along an edge.
  if (f.lightLeak > 0) {
    const ph = time * 0.35;
    const x = W * (0.5 + 0.6 * Math.sin(ph)), y = H * (0.15 + 0.2 * Math.cos(ph * 1.3));
    const rad = S * (0.55 + 0.15 * Math.sin(ph * 2.1));
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, 'rgba(255,170,70,0.85)');
    g.addColorStop(0.45, 'rgba(255,80,40,0.35)');
    g.addColorStop(1, 'rgba(255,60,20,0)');
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.55 * f.lightLeak * (0.75 + 0.25 * Math.sin(time * 1.7));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  // Burnt / faded edges.
  if (f.burn > 0) {
    const g = ctx.createRadialGradient(W / 2, H / 2, S * 0.35, W / 2, H / 2, Math.hypot(W, H) / 2);
    g.addColorStop(0, 'rgba(120,60,20,0)');
    g.addColorStop(0.75, 'rgba(110,55,20,0.35)');
    g.addColorStop(1, 'rgba(40,15,5,0.95)');
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = f.burn;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  // VHS: scanlines, tracking band, colour bleed tint.
  if (f.vhs > 0) {
    ctx.save();
    const pat = scanPattern(ctx, H);
    if (pat) { ctx.globalAlpha = 0.35 * f.vhs; ctx.fillStyle = pat; ctx.fillRect(0, 0, W, H); }
    // tracking band rolling down the frame
    const by = ((time * 0.18) % 1.3 - 0.15) * H;
    const bh = H * 0.05;
    ctx.globalAlpha = 0.25 * f.vhs;
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.6)' : 'rgba(0,0,0,0.5)';
      ctx.fillRect(r() * W, by + r() * bh, W * (0.05 + r() * 0.3), Math.max(1, H * 0.002));
    }
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.08 * f.vhs;
    ctx.fillStyle = '#ff2a6d';
    ctx.fillRect(Math.max(1, W * 0.002), 0, W, H);
    ctx.fillStyle = '#05d9e8';
    ctx.fillRect(-Math.max(1, W * 0.002), 0, W, H);
    ctx.restore();
  }

  // Scratches: thin vertical lines that jump every frame.
  if (f.scratches > 0) {
    const n = Math.round(1 + f.scratches * 5 * r());
    ctx.save();
    for (let i = 0; i < n; i++) {
      const x = r() * W;
      const light = r() > 0.35;
      ctx.strokeStyle = light ? 'rgba(255,255,240,1)' : 'rgba(20,15,10,1)';
      ctx.globalAlpha = (0.15 + 0.45 * r()) * f.scratches;
      ctx.lineWidth = Math.max(1, S * (0.0008 + 0.0018 * r()));
      ctx.beginPath();
      const y0 = r() * H * 0.3, y1 = H - r() * H * 0.3;
      ctx.moveTo(x, y0);
      ctx.bezierCurveTo(x + (r() - 0.5) * S * 0.01, H * 0.4, x + (r() - 0.5) * S * 0.01, H * 0.6, x + (r() - 0.5) * S * 0.006, y1);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Dust & hairs.
  if (f.dust > 0) {
    const n = Math.round(f.dust * 14 * r());
    ctx.save();
    for (let i = 0; i < n; i++) {
      const x = r() * W, y = r() * H;
      ctx.globalAlpha = (0.3 + 0.6 * r()) * f.dust;
      ctx.fillStyle = r() > 0.4 ? '#0c0a08' : '#f5f0e0';
      if (r() > 0.8) {
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = Math.max(1, S * 0.0012);
        ctx.beginPath(); ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + (r() - 0.5) * S * 0.04, y + (r() - 0.5) * S * 0.04, x + (r() - 0.5) * S * 0.05, y + (r() - 0.5) * S * 0.05);
        ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(x, y, Math.max(0.6, S * (0.001 + 0.004 * r())), 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  // Flicker: projector brightness pumping.
  if (f.flicker > 0) {
    const v = (r() - 0.5) * 2;
    ctx.save();
    ctx.globalAlpha = Math.abs(v) * 0.16 * f.flicker;
    ctx.fillStyle = v > 0 ? '#fff6e0' : '#000';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
}

/** Framing + stamps (drawn after effects; captions go on top of these). */
export function drawFilmFrame(ctx: Ctx2D, time: number, W: number, H: number, f: FilmFx): void {
  const S = Math.min(W, H);
  if (f.letterbox > 0) {
    const bar = Math.round(H * 0.12 * f.letterbox);
    ctx.save(); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, bar); ctx.fillRect(0, H - bar, W, bar); ctx.restore();
  }
  ctx.save();
  switch (f.frame) {
    case 'film': {
      const side = Math.round(W * 0.055);
      ctx.fillStyle = '#0b0a09';
      ctx.fillRect(0, 0, side, H); ctx.fillRect(W - side, 0, side, H);
      const hole = side * 0.42, gap = hole * 1.9;
      const off = (time * 24 * gap * 0.25) % gap;
      ctx.fillStyle = 'rgba(235,225,200,0.85)';
      for (let y = -gap + off; y < H + gap; y += gap) {
        for (const x of [side * 0.29, W - side * 0.71]) {
          ctx.beginPath();
          const w = hole, h = hole * 0.75, rr = hole * 0.18;
          ctx.moveTo(x + rr, y); ctx.arcTo(x + w, y, x + w, y + h, rr); ctx.arcTo(x + w, y + h, x, y + h, rr); ctx.arcTo(x, y + h, x, y, rr); ctx.arcTo(x, y, x + w, y, rr);
          ctx.fill();
        }
      }
      break;
    }
    case 'polaroid': {
      const b = S * 0.035;
      ctx.fillStyle = '#f2eee3';
      ctx.fillRect(0, 0, W, b); ctx.fillRect(0, 0, b, H); ctx.fillRect(W - b, 0, b, H); ctx.fillRect(0, H - b * 3.2, W, b * 3.2);
      break;
    }
    case 'tv': {
      const g = ctx.createRadialGradient(W / 2, H / 2, S * 0.45, W / 2, H / 2, Math.hypot(W, H) / 1.8);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.95)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const pat = scanPattern(ctx, H);
      if (pat) { ctx.globalAlpha = 0.25; ctx.fillStyle = pat; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
      roundedMask(ctx, W, H, S * 0.08);
      break;
    }
    case 'rounded':
      roundedMask(ctx, W, H, S * 0.05);
      break;
  }
  ctx.restore();
  if (f.stamp !== 'none') drawStamp(ctx, time, W, H, f);
}

function roundedMask(ctx: Ctx2D, W: number, H: number, rad: number) {
  ctx.save();
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.moveTo(rad, 0); ctx.arcTo(0, 0, 0, rad, rad); ctx.lineTo(0, H - rad); ctx.arcTo(0, H, rad, H, rad);
  ctx.lineTo(W - rad, H); ctx.arcTo(W, H, W, H - rad, rad); ctx.lineTo(W, rad); ctx.arcTo(W, 0, W - rad, 0, rad); ctx.closePath();
  ctx.fill('evenodd');
  ctx.restore();
}

const pad2 = (n: number) => String(Math.floor(n)).padStart(2, '0');

function drawStamp(ctx: Ctx2D, time: number, W: number, H: number, f: FilmFx) {
  const S = Math.min(W, H);
  const fs = Math.round(S * 0.042);
  const m = S * 0.05;
  const tc = `${pad2(time / 3600)}:${pad2((time / 60) % 60)}:${pad2(time % 60)}`;
  ctx.save();
  ctx.textBaseline = 'top';
  switch (f.stamp) {
    case 'vhs-date': {
      ctx.font = `700 ${fs}px "VCR OSD Mono", "Courier New", monospace`;
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowBlur = fs * 0.2;
      ctx.fillText('PLAY ▶', m, m);
      ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
      ctx.fillStyle = '#ffb000';
      ctx.fillText(f.stampText || 'JUN 14 1994', W - m, H - m);
      ctx.fillText(`${pad2(10 + (time / 3600))}:${pad2(32 + (time / 60) % 28)} PM`, W - m, H - m - fs * 1.2);
      break;
    }
    case 'cctv': {
      ctx.font = `600 ${fs * 0.85}px "Courier New", monospace`;
      ctx.fillStyle = 'rgba(235,255,235,0.92)';
      ctx.shadowColor = '#000'; ctx.shadowBlur = fs * 0.15;
      ctx.fillText(f.stampText || 'CAM 03  LOBBY', m, m);
      ctx.textAlign = 'right';
      ctx.fillText(`2024-03-11  ${tc}`, W - m, m);
      if (Math.floor(time * 1.5) % 2 === 0) {
        ctx.fillStyle = '#ff2b2b';
        ctx.beginPath(); ctx.arc(W - m - fs * 0.4, m + fs * 1.9, fs * 0.32, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(235,255,235,0.92)';
        ctx.fillText('REC', W - m - fs * 1.0, m + fs * 1.45);
      }
      break;
    }
    case 'rec': {
      const L = S * 0.07, lw = Math.max(2, S * 0.004);
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = lw;
      const corners: [number, number, number, number][] = [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]];
      for (const [x, y, sx, sy] of corners) { ctx.beginPath(); ctx.moveTo(x, y + sy * L); ctx.lineTo(x, y); ctx.lineTo(x + sx * L, y); ctx.stroke(); }
      ctx.font = `700 ${fs}px "Segoe UI", Arial, sans-serif`;
      ctx.fillStyle = '#fff'; ctx.shadowColor = '#000'; ctx.shadowBlur = fs * 0.2;
      if (Math.floor(time * 1.2) % 2 === 0) { ctx.fillStyle = '#ff3030'; ctx.beginPath(); ctx.arc(m + L * 0.6, m + L * 0.75, fs * 0.33, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#fff';
      ctx.fillText('REC', m + L * 0.6 + fs * 0.55, m + L * 0.75 - fs * 0.5);
      ctx.textAlign = 'right';
      ctx.fillText(tc, W - m - L * 0.4, m + L * 0.4);
      ctx.textBaseline = 'bottom';
      ctx.fillText(f.stampText || 'HD 1080', W - m - L * 0.4, H - m - L * 0.3);
      break;
    }
    case 'archive': {
      ctx.font = `700 ${fs * 0.7}px "Courier New", monospace`;
      ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
      const text = f.stampText || 'ARCHIVE FOOTAGE';
      const tw = ctx.measureText(text).width;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(W - m - tw - fs * 0.5, H - m - fs * 1.05, tw + fs, fs * 1.1);
      ctx.fillStyle = 'rgba(240,235,220,0.92)';
      ctx.fillText(text, W - m, H - m - fs * 0.15);
      break;
    }
  }
  ctx.restore();
}
