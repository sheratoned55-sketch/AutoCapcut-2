// Audio-only mode: the app makes its OWN visuals — no stock sites, no APIs,
// no licences. Each segment gets a documentary-style card generated on a
// canvas from the segment's keywords, saved as a normal JPEG image so it flows
// through the existing matching/timeline exactly like a user-added image.
import { Segment, TranscriptWord } from '../types';
import { extractKeywords, rng, hashStr } from './text';

type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export const VISUAL_DESIGNS = [
  { id: 'archive-paper', name: 'Archive Paper' },
  { id: 'dark-film', name: 'Dark Film' },
  { id: 'map-grid', name: 'Map Grid' },
  { id: 'evidence-board', name: 'Evidence Board' },
  { id: 'year-stamp', name: 'Year Stamp' },
  { id: 'night-city', name: 'Night City' },
  { id: 'starfield', name: 'Starfield' },
  { id: 'blueprint', name: 'Blueprint' },
] as const;
export type VisualDesignId = (typeof VISUAL_DESIGNS)[number]['id'];

const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = '"Segoe UI", Inter, Arial, sans-serif';
const IMPACT = 'Impact, "Arial Black", sans-serif';
const MONO = '"Courier New", monospace';

/**
 * Audio-only segmentation: group transcript words into sentence-sized
 * segments (≈3–9 s). Segments are contiguous: first starts at 0, each ends
 * where the next begins, the last ends at the audio end — the same invariant
 * the existing timeline builder relies on.
 */
export function segmentsFromTranscript(words: TranscriptWord[], audioDuration: number): { text: string; startTime: number; endTime: number }[] {
  const out: { text: string; startTime: number; endTime: number }[] = [];
  if (!words.length) {
    const n = Math.max(1, Math.round(audioDuration / 6));
    const d = audioDuration / n;
    for (let i = 0; i < n; i++) out.push({ text: '', startTime: i * d, endTime: i === n - 1 ? audioDuration : (i + 1) * d });
    return out;
  }
  let cur: TranscriptWord[] = [];
  const groups: TranscriptWord[][] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    cur.push(w);
    const dur = w.end - cur[0].start;
    const endsSentence = /[.!?؟۔]$/.test(w.word.trim());
    const softBreak = /[,;:]$/.test(w.word.trim());
    if ((endsSentence && dur >= 3) || (softBreak && dur >= 6) || dur >= 9) { groups.push(cur); cur = []; }
  }
  if (cur.length) {
    if (groups.length && cur[cur.length - 1].end - cur[0].start < 2) groups[groups.length - 1].push(...cur);
    else groups.push(cur);
  }
  groups.forEach((g, i) => {
    const start = i === 0 ? 0 : g[0].start;
    out.push({ text: g.map((w) => w.word.trim()).join(' '), startTime: start, endTime: 0 });
  });
  for (let i = 0; i < out.length; i++) out[i].endTime = i < out.length - 1 ? out[i + 1].startTime : audioDuration;
  return out.filter((s, i) => s.endTime > s.startTime || i === out.length - 1);
}

/**
 * Audio + numbered media, no script: exactly `n` contiguous segments (one per
 * image number), with cut points snapped to sentence ends near even spacing.
 */
export function segmentsFromTranscriptN(words: TranscriptWord[], audioDuration: number, n: number): { text: string; startTime: number; endTime: number }[] {
  n = Math.max(1, Math.floor(n));
  if (words.length < n) {
    const d = audioDuration / n;
    return Array.from({ length: n }, (_, i) => ({
      text: words.filter((w) => w.start >= i * d && w.start < (i + 1) * d).map((w) => w.word.trim()).join(' '),
      startTime: i * d, endTime: i === n - 1 ? audioDuration : (i + 1) * d,
    }));
  }
  const cuts: number[] = []; // word index where each segment 2..n starts
  const avg = audioDuration / n;
  let prev = 0;
  for (let k = 1; k < n; k++) {
    const target = k * avg;
    const minIdx = prev + 1, maxIdx = words.length - (n - k);
    let best = -1, bestScore = Infinity;
    for (let i = minIdx; i <= maxIdx; i++) {
      const dist = Math.abs(words[i].start - target);
      if (dist > avg * 0.45 && best !== -1) { if (words[i].start > target) break; continue; }
      const sentence = /[.!?؟۔]$/.test(words[i - 1].word.trim()) ? 0 : /[,;:]$/.test(words[i - 1].word.trim()) ? 0.35 : 1;
      const score = dist / avg + sentence * 0.5;
      if (score < bestScore) { bestScore = score; best = i; }
    }
    if (best < minIdx) best = Math.min(maxIdx, minIdx);
    cuts.push(best); prev = best;
  }
  const bounds = [0, ...cuts, words.length];
  const out = [];
  for (let k = 0; k < n; k++) {
    const ws = words.slice(bounds[k], bounds[k + 1]);
    out.push({ text: ws.map((w) => w.word.trim()).join(' '), startTime: k === 0 ? 0 : words[bounds[k]].start, endTime: 0 });
  }
  for (let k = 0; k < n; k++) out[k].endTime = k < n - 1 ? out[k + 1].startTime : audioDuration;
  return out;
}

/** Pick a design that suits the words (deterministic, varies with seed). */
export function pickDesign(keywords: string[], seed: number, style?: string): VisualDesignId {
  const k = keywords.join(' ').toLowerCase();
  if (/\b1[5-9]\d\d\b|\b20\d\d\b/.test(k)) return 'year-stamp';
  if (/murder|police|suspect|crime|evidence|detective|victim|killer/.test(k)) return seed % 2 ? 'evidence-board' : 'dark-film';
  if (/city|street|town|night|london|york|paris/.test(k)) return 'night-city';
  if (/sea|ocean|voyage|map|country|island|travel|journey|border|route/.test(k)) return 'map-grid';
  if (/space|star|planet|universe|sky|moon/.test(k)) return 'starfield';
  if (/machine|engine|build|design|plan|invent|science|technology/.test(k)) return 'blueprint';
  const pool: VisualDesignId[] = style === 'true-crime' ? ['dark-film', 'evidence-board', 'night-city']
    : style === 'ai-story' ? ['starfield', 'night-city', 'blueprint', 'dark-film']
    : ['archive-paper', 'dark-film', 'map-grid', 'archive-paper', 'year-stamp'];
  return pool[seed % pool.length];
}

function wrapLines(ctx: Ctx2D, text: string, maxW: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const w of text.split(/\s+/).filter(Boolean)) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t;
  }
  if (line) out.push(line);
  return out;
}

function speckle(ctx: Ctx2D, W: number, H: number, r: () => number, n: number, color: string, maxR: number) {
  ctx.fillStyle = color;
  for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.arc(r() * W, r() * H, r() * maxR, 0, Math.PI * 2); ctx.fill(); }
}

function vignette(ctx: Ctx2D, W: number, H: number, a: number) {
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, Math.hypot(W, H) / 2);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${a})`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}

/** Paint one generated visual. Pure function of (design, keywords, text, seed). */
export function paintVisual(ctx: Ctx2D, W: number, H: number, design: VisualDesignId, keywords: string[], text: string, seed: number): void {
  const r = rng(seed * 9973 + hashStr(keywords.join('|')));
  const S = Math.min(W, H);
  const main = (keywords[0] || text.split(/\s+/).slice(0, 2).join(' ') || 'Chapter').toUpperCase();
  const rest = keywords.slice(1).map((k) => k.toUpperCase());
  const quote = text.length > 140 ? text.slice(0, 137).trim() + '…' : text;
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  switch (design) {
    case 'archive-paper': {
      ctx.fillStyle = '#d9cba9'; ctx.fillRect(0, 0, W, H);
      speckle(ctx, W, H, r, 900, 'rgba(90,70,40,0.08)', S * 0.006);
      for (let i = 0; i < 6; i++) { ctx.fillStyle = `rgba(110,80,40,${0.04 + r() * 0.05})`; ctx.beginPath(); ctx.ellipse(r() * W, r() * H, S * (0.1 + r() * 0.25), S * (0.05 + r() * 0.15), r() * 3, 0, Math.PI * 2); ctx.fill(); }
      ctx.strokeStyle = 'rgba(60,45,25,0.5)'; ctx.lineWidth = S * 0.004; ctx.strokeRect(W * 0.06, H * 0.08, W * 0.88, H * 0.84);
      ctx.fillStyle = '#2b2116'; ctx.font = `700 ${S * 0.13}px ${SERIF}`;
      ctx.fillText(main, W / 2, H * 0.42);
      ctx.font = `400 ${S * 0.045}px ${SERIF}`; ctx.fillStyle = '#4a3a26';
      ctx.fillText(rest.join('  ·  '), W / 2, H * 0.56);
      ctx.font = `italic 400 ${S * 0.035}px ${SERIF}`;
      wrapLines(ctx, quote, W * 0.7).slice(0, 2).forEach((l, i) => ctx.fillText(l, W / 2, H * 0.7 + i * S * 0.05));
      vignette(ctx, W, H, 0.45);
      break;
    }
    case 'dark-film': {
      ctx.fillStyle = '#0b0b0d'; ctx.fillRect(0, 0, W, H);
      const g = ctx.createRadialGradient(W * (0.3 + r() * 0.4), H * 0.4, 0, W / 2, H / 2, W * 0.7);
      g.addColorStop(0, 'rgba(120,110,95,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 8; i++) { ctx.fillStyle = `rgba(255,255,255,${0.03 + r() * 0.05})`; ctx.fillRect(r() * W, 0, 1 + r() * 2, H); }
      ctx.fillStyle = '#ece6da'; ctx.font = `900 ${S * 0.14}px ${IMPACT}`;
      ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = S * 0.03;
      ctx.fillText(main, W / 2, H * 0.47);
      ctx.shadowBlur = 0; ctx.fillStyle = '#b5121b'; ctx.fillRect(W / 2 - S * 0.2, H * 0.57, S * 0.4, S * 0.008);
      ctx.fillStyle = '#9d978b'; ctx.font = `600 ${S * 0.04}px ${SANS}`;
      ctx.fillText(rest.join('   '), W / 2, H * 0.64);
      vignette(ctx, W, H, 0.8);
      break;
    }
    case 'map-grid': {
      ctx.fillStyle = '#1d2a2c'; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(200,210,190,0.1)'; ctx.lineWidth = 1;
      for (let x = 0; x < W; x += S * 0.07) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
      for (let y = 0; y < H; y += S * 0.07) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      ctx.fillStyle = 'rgba(176,160,120,0.28)';
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        const cx = r() * W, cy = r() * H, rad = S * (0.12 + r() * 0.2);
        for (let a = 0; a <= 24; a++) { const ang = (a / 24) * Math.PI * 2; const rr = rad * (0.7 + r() * 0.45); const x = cx + Math.cos(ang) * rr * 1.3, y = cy + Math.sin(ang) * rr; if (a === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
        ctx.fill();
      }
      const px = W * (0.3 + r() * 0.4), py = H * (0.35 + r() * 0.2);
      ctx.fillStyle = '#d7263d'; ctx.beginPath(); ctx.arc(px, py, S * 0.018, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#d7263d'; ctx.lineWidth = S * 0.004; ctx.beginPath(); ctx.arc(px, py, S * 0.05, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#f1ece0'; ctx.font = `800 ${S * 0.09}px ${SANS}`;
      ctx.fillText(main, W / 2, H * 0.78);
      ctx.font = `500 ${S * 0.035}px ${SANS}`; ctx.fillStyle = '#b9b3a2'; ctx.fillText(rest.join('  ›  '), W / 2, H * 0.87);
      vignette(ctx, W, H, 0.55);
      break;
    }
    case 'evidence-board': {
      ctx.fillStyle = '#5a3f2a'; ctx.fillRect(0, 0, W, H);
      speckle(ctx, W, H, r, 1500, 'rgba(30,18,10,0.25)', S * 0.004);
      const cards = [main, ...rest, 'EVIDENCE'].slice(0, 4);
      const pos = cards.map((_, i) => [W * (0.2 + (i % 2) * 0.55 + (r() - 0.5) * 0.08), H * (0.3 + Math.floor(i / 2) * 0.4 + (r() - 0.5) * 0.06)]);
      ctx.strokeStyle = '#c1121f'; ctx.lineWidth = S * 0.004;
      for (let i = 1; i < pos.length; i++) { ctx.beginPath(); ctx.moveTo(pos[0][0], pos[0][1]); ctx.lineTo(pos[i][0], pos[i][1]); ctx.stroke(); }
      cards.forEach((c, i) => {
        const [x, y] = pos[i];
        ctx.save(); ctx.translate(x, y); ctx.rotate((r() - 0.5) * 0.15);
        ctx.font = `700 ${S * (i ? 0.045 : 0.06)}px ${MONO}`;
        const w = Math.min(W * 0.4, ctx.measureText(c).width + S * 0.08), h = S * (i ? 0.13 : 0.16);
        ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = S * 0.02;
        ctx.fillStyle = i ? '#f2ecd9' : '#fff7c2'; ctx.fillRect(-w / 2, -h / 2, w, h);
        ctx.shadowBlur = 0; ctx.fillStyle = '#1a1a1a'; ctx.fillText(c, 0, 0);
        ctx.fillStyle = '#c1121f'; ctx.beginPath(); ctx.arc(0, -h / 2 + S * 0.012, S * 0.012, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      });
      vignette(ctx, W, H, 0.6);
      break;
    }
    case 'year-stamp': {
      const year = (text.match(/\b(1[5-9]\d\d|20\d\d)\b/) || [])[0] || (keywords.find((k) => /^\d{3,4}$/.test(k))) || main;
      ctx.fillStyle = '#121212'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.font = `900 ${S * 0.6}px ${IMPACT}`; ctx.fillText(year, W / 2, H / 2);
      ctx.fillStyle = '#e0b341'; ctx.font = `900 ${S * 0.22}px ${IMPACT}`; ctx.fillText(year, W / 2, H * 0.44);
      const sub = keywords.filter((k) => k !== year).map((k) => k.toUpperCase()).join('  ·  ');
      ctx.fillStyle = '#e8e3d8'; ctx.font = `600 ${S * 0.045}px ${SANS}`; ctx.fillText(sub, W / 2, H * 0.62);
      vignette(ctx, W, H, 0.6);
      break;
    }
    case 'night-city': {
      ctx.fillStyle = '#0b1020'; ctx.fillRect(0, 0, W, H);
      const g = ctx.createLinearGradient(0, H * 0.4, 0, H);
      g.addColorStop(0, 'rgba(60,70,120,0)'); g.addColorStop(1, 'rgba(255,150,80,0.25)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      let x = 0;
      while (x < W) {
        const bw = S * (0.05 + r() * 0.1), bh = H * (0.15 + r() * 0.4);
        ctx.fillStyle = '#05070d'; ctx.fillRect(x, H - bh, bw, bh);
        ctx.fillStyle = 'rgba(255,210,120,0.55)';
        for (let wy = H - bh + S * 0.02; wy < H - S * 0.02; wy += S * 0.03) for (let wx = x + S * 0.01; wx < x + bw - S * 0.015; wx += S * 0.022) if (r() < 0.25) ctx.fillRect(wx, wy, S * 0.008, S * 0.012);
        x += bw + S * 0.004;
      }
      ctx.fillStyle = '#f5f1e8'; ctx.font = `800 ${S * 0.11}px ${SANS}`; ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = S * 0.03;
      ctx.fillText(main, W / 2, H * 0.3);
      ctx.font = `500 ${S * 0.04}px ${SANS}`; ctx.fillStyle = '#c3c8d8'; ctx.fillText(rest.join('  ·  '), W / 2, H * 0.41);
      break;
    }
    case 'starfield': {
      ctx.fillStyle = '#04050a'; ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 700; i++) { ctx.fillStyle = `rgba(255,255,255,${r() * 0.9})`; ctx.fillRect(r() * W, r() * H, r() * 2.2, r() * 2.2); }
      const neb = ctx.createRadialGradient(W * r(), H * r(), 0, W / 2, H / 2, W * 0.6);
      neb.addColorStop(0, 'rgba(90,60,160,0.35)'); neb.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = neb; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#ffffff'; ctx.font = `300 ${S * 0.12}px ${SANS}`; ctx.fillText(main.split('').join(' '), W / 2, H * 0.47);
      ctx.font = `500 ${S * 0.036}px ${SANS}`; ctx.fillStyle = '#a9b0d0'; ctx.fillText(rest.join('   '), W / 2, H * 0.6);
      break;
    }
    default: { // blueprint
      ctx.fillStyle = '#0f3460'; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1;
      for (let gx = 0; gx < W; gx += S * 0.035) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); }
      for (let gy = 0; gy < H; gy += S * 0.035) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = S * 0.003;
      ctx.beginPath(); ctx.arc(W * 0.75, H * 0.35, S * 0.15, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeRect(W * 0.12, H * 0.62, W * 0.3, H * 0.2);
      ctx.beginPath(); ctx.moveTo(W * 0.42, H * 0.72); ctx.lineTo(W * 0.62, H * 0.45); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.font = `700 ${S * 0.1}px ${MONO}`; ctx.fillText(main, W / 2, H * 0.48);
      ctx.font = `400 ${S * 0.035}px ${MONO}`; ctx.fillText(rest.join(' / '), W / 2, H * 0.58);
    }
  }
  ctx.restore();
}

/** Render a generated visual to a JPEG Blob (1920×1080). */
export async function generateVisualBlob(design: VisualDesignId, keywords: string[], text: string, seed: number, W = 1920, H = 1080): Promise<Blob> {
  if (typeof OffscreenCanvas !== 'undefined') {
    const c = new OffscreenCanvas(W, H);
    const ctx = c.getContext('2d')!;
    paintVisual(ctx, W, H, design, keywords, text, seed);
    return await c.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
  }
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  paintVisual(c.getContext('2d')!, W, H, design, keywords, text, seed);
  return await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('encode failed'))), 'image/jpeg', 0.9));
}

export function keywordsFor(seg: Pick<Segment, 'text'>, projectName: string): string[] {
  const k = extractKeywords(seg.text, 3);
  return k.length ? k : extractKeywords(projectName, 2).concat(k).slice(0, 3);
}
