// Captions built from the EXISTING transcript word timings (no re-timing of the
// transcript, no change to transcription). Lines are a display grouping only.
import { CaptionSettings, CaptionStyleDef, Segment, TranscriptWord } from '../types';
import { cleanWord, emojiFor, hasRtl, isKeyword } from './text';

type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface CapWord { text: string; start: number; end: number; key: boolean }
export interface CapLine { index: number; start: number; end: number; words: CapWord[]; text: string }

const SANS = '"Segoe UI", Inter, Arial, Helvetica, sans-serif';
const IMPACT = 'Impact, "Anton", "Arial Black", "Segoe UI Black", sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';
const MONO = '"Courier New", Courier, monospace';
const ROUND = '"Arial Rounded MT Bold", "Segoe UI", Arial, sans-serif';
const NASTALIQ = '"Jameel Noori Nastaleeq", "Noto Nastaliq Urdu", "Urdu Typesetting", "Segoe UI", sans-serif';

const base: CaptionStyleDef = {
  id: '', name: '', font: SANS, size: 0.062, weight: 800, color: '#ffffff', highlight: '#ffd84d', stroke: '#000000', strokeWidth: 0.09,
  bg: 'none', bgColor: 'rgba(0,0,0,0.6)', position: 'bottom', uppercase: false, maxWords: 4, anim: 'none', shadow: true,
};
const S = (id: string, name: string, o: Partial<CaptionStyleDef>): CaptionStyleDef => ({ ...base, ...o, id, name });

export const CAPTION_STYLES: CaptionStyleDef[] = [
  S('karaoke', 'Karaoke Highlight', { anim: 'karaoke', highlight: '#ffd84d', maxWords: 5 }),
  S('hormozi', 'Hormozi Bold Center', { font: IMPACT, weight: 900, size: 0.085, uppercase: true, position: 'center', maxWords: 3, anim: 'word-pop', highlight: '#3dff6e', strokeWidth: 0.14 }),
  S('neon', 'Neon Glow', { color: '#e9fbff', highlight: '#4df3ff', glow: true, stroke: '#0a2a33', strokeWidth: 0.04, anim: 'karaoke', shadow: false }),
  S('doc-serif', 'Documentary Serif Bottom', { font: SERIF, weight: 500, size: 0.05, maxWords: 8, stroke: '#000', strokeWidth: 0, bg: 'box', bgColor: 'rgba(0,0,0,0.55)', anim: 'fade' }),
  S('typewriter', 'Typewriter', { font: MONO, weight: 700, size: 0.052, maxWords: 7, anim: 'typewriter', strokeWidth: 0, bg: 'box', bgColor: 'rgba(10,10,10,0.7)' }),
  S('word-pop', 'Word Pop', { font: IMPACT, weight: 900, size: 0.075, uppercase: true, maxWords: 3, anim: 'word-pop', highlight: '#ffffff' }),
  S('bounce', 'Bounce In', { font: ROUND, weight: 900, size: 0.07, maxWords: 4, anim: 'bounce', highlight: '#ffb020' }),
  S('fade-line', 'Fade Line', { weight: 600, size: 0.055, maxWords: 7, anim: 'fade', strokeWidth: 0.05 }),
  S('pill', 'Pill Background', { weight: 800, size: 0.056, maxWords: 5, bg: 'pill', bgColor: 'rgba(255,255,255,0.94)', color: '#111111', highlight: '#e0245e', stroke: '#000', strokeWidth: 0, shadow: false, anim: 'karaoke' }),
  S('thick-outline', 'Thick Outline', { font: IMPACT, size: 0.08, uppercase: true, strokeWidth: 0.2, maxWords: 3, anim: 'pop' }),
  S('letterbox', 'Cinematic Letterbox', { font: SERIF, weight: 400, size: 0.045, maxWords: 9, letterbox: true, strokeWidth: 0, shadow: false, italic: true, anim: 'fade', color: '#f0ece2' }),
  S('ticker', 'News Ticker', { weight: 800, size: 0.045, maxWords: 9, anim: 'ticker', bg: 'box', bgColor: '#c8102e', strokeWidth: 0, shadow: false, uppercase: true }),
  S('glitch', 'Glitch', { font: IMPACT, size: 0.075, uppercase: true, maxWords: 3, anim: 'glitch', strokeWidth: 0.06 }),
  S('gradient', 'Gradient Text', { font: IMPACT, size: 0.08, uppercase: true, maxWords: 3, gradient: ['#ffd84d', '#ff4d8d'], strokeWidth: 0.08, anim: 'pop' }),
  S('shadow-3d', '3D Shadow', { font: IMPACT, size: 0.08, uppercase: true, maxWords: 3, shadow3d: true, strokeWidth: 0.05, highlight: '#ffd84d', anim: 'pop' }),
  S('minimal', 'Minimal Small', { weight: 500, size: 0.036, maxWords: 9, strokeWidth: 0, shadow: true, anim: 'fade' }),
  S('big-hook', 'Big Hook', { font: IMPACT, weight: 900, size: 0.11, uppercase: true, position: 'center', maxWords: 2, strokeWidth: 0.16, anim: 'word-pop', highlight: '#ff3b30' }),
  S('keyword', 'Keyword Colour', { weight: 900, size: 0.064, maxWords: 4, keywordColor: '#ffd84d', anim: 'pop' }),
  S('emoji', 'Auto Emoji', { font: ROUND, weight: 900, size: 0.066, maxWords: 4, emoji: true, keywordColor: '#7dffb0', anim: 'bounce' }),
  S('classic-yellow', 'Classic Yellow', { weight: 700, size: 0.054, color: '#ffe14d', highlight: '#ffe14d', maxWords: 8, strokeWidth: 0.07, anim: 'none' }),
  S('callout', 'Keyword Callouts (documentary)', { font: '"Segoe UI Black", "Arial Black", "Segoe UI", sans-serif', weight: 900, size: 0.07, uppercase: true, position: 'center', maxWords: 6, keywordColor: '#ff8a2a', highlight: '#ff8a2a', anim: 'pop', strokeWidth: 0, shadow: true, callout: true }),
  S('callout-low', 'Keyword Callouts · lower', { font: '"Segoe UI Black", "Arial Black", "Segoe UI", sans-serif', weight: 900, size: 0.058, uppercase: true, position: 'bottom', maxWords: 6, keywordColor: '#ffc23d', highlight: '#ffc23d', anim: 'pop', strokeWidth: 0, shadow: true, callout: true }),
  S('callout-red', 'Keyword Callouts · red', { font: '"Segoe UI Black", "Arial Black", "Segoe UI", sans-serif', weight: 900, size: 0.064, uppercase: true, position: 'center', maxWords: 6, keywordColor: '#d32f2f', highlight: '#d32f2f', anim: 'pop', strokeWidth: 0, shadow: true, callout: true }),
  S('urdu-mix', 'Roman Urdu / Urdu Mix', { font: NASTALIQ, weight: 700, size: 0.06, maxWords: 6, rtl: true, anim: 'fade', bg: 'box', bgColor: 'rgba(0,0,0,0.5)', strokeWidth: 0 }),
];

export const FONT_CHOICES: { label: string; value: string }[] = [
  { label: 'Sans (Segoe/Inter)', value: SANS },
  { label: 'Impact / Bold', value: IMPACT },
  { label: 'Serif (Georgia)', value: SERIF },
  { label: 'Typewriter', value: MONO },
  { label: 'Rounded', value: ROUND },
  { label: 'Urdu Nastaliq', value: NASTALIQ },
];

export const DEFAULT_CAPTIONS: CaptionSettings = { enabled: false, styleId: 'karaoke', animate: true };

export function resolveCaptionStyle(c: CaptionSettings | undefined, presets: CaptionStyleDef[] = []): CaptionStyleDef {
  const id = c?.styleId || 'karaoke';
  let st = c?.custom && id === 'custom' ? c.custom : (CAPTION_STYLES.find((s) => s.id === id) || presets.find((s) => s.id === id) || CAPTION_STYLES[0]);
  if (c?.overrides) st = { ...st, ...c.overrides };
  return st;
}

// ─── Lines ───────────────────────────────────────────────────────

function applyReplacements(text: string, reps?: { find: string; replace: string }[]): string {
  if (!reps?.length) return text;
  let t = text;
  for (const r of reps) {
    if (!r.find) continue;
    const esc = r.find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    t = t.replace(new RegExp(esc, 'gi'), r.replace);
  }
  return t;
}

function wordsFromText(text: string, start: number, end: number): CapWord[] {
  const parts = text.split(/\s+/).filter(Boolean);
  const n = Math.max(1, parts.length);
  const d = Math.max(0.01, end - start) / n;
  return parts.map((w, i) => ({ text: w, start: start + i * d, end: start + (i + 1) * d, key: isKeyword(w, i) }));
}

/**
 * Group transcript words into caption lines. Uses the transcript's own word
 * timestamps as-is. Falls back to segment text spread across the segment's
 * existing time range when there is no transcript.
 */
export function buildCaptionLines(transcript: TranscriptWord[], segments: Segment[], maxWords: number, c?: CaptionSettings): CapLine[] {
  const raw: { start: number; end: number; words: CapWord[] }[] = [];
  const mw = Math.max(1, Math.min(12, maxWords));
  if (transcript.length) {
    let cur: CapWord[] = [];
    let posInSentence = 0;
    const flush = () => { if (cur.length) raw.push({ start: cur[0].start, end: cur[cur.length - 1].end, words: cur }); cur = []; };
    for (let i = 0; i < transcript.length; i++) {
      const w = transcript[i];
      const text = w.word.trim();
      if (!text) continue;
      cur.push({ text, start: w.start, end: Math.max(w.end, w.start + 0.05), key: isKeyword(text, posInSentence) });
      posInSentence++;
      const next = transcript[i + 1];
      const endsSentence = /[.!?؟۔]$/.test(text);
      if (endsSentence) posInSentence = 0;
      const gap = next ? next.start - w.end : 0;
      if (cur.length >= mw || (endsSentence && cur.length >= 2) || gap > 0.7 || /[,;:]$/.test(text) && cur.length >= Math.ceil(mw * 0.6)) flush();
    }
    flush();
  } else {
    for (const s of segments) {
      if (!s.text.trim() || s.endTime <= s.startTime) continue;
      const parts = s.text.split(/\s+/).filter(Boolean);
      const chunks = Math.ceil(parts.length / mw);
      const d = (s.endTime - s.startTime) / chunks;
      for (let k = 0; k < chunks; k++) {
        const st = s.startTime + k * d;
        raw.push({ start: st, end: st + d, words: wordsFromText(parts.slice(k * mw, (k + 1) * mw).join(' '), st, st + d) });
      }
    }
  }
  // hold each line until the next one starts (max +0.4s) so captions don't flicker
  return raw.map((l, i) => {
    const nextStart = raw[i + 1]?.start ?? l.end + 0.4;
    const end = Math.min(Math.max(l.end, l.start + 0.3) + 0.4, nextStart);
    let words = l.words;
    const original = words.map((w) => w.text).join(' ');
    const edited = c?.edits?.[i];
    let text = edited !== undefined ? edited : original;
    text = applyReplacements(text, c?.replacements);
    if (text !== original) {
      const parts = text.split(/\s+/).filter(Boolean);
      words = parts.length === words.length
        ? words.map((w, k) => ({ ...w, text: parts[k], key: isKeyword(parts[k], k) }))
        : wordsFromText(text, l.start, l.end);
    }
    return { index: i, start: l.start, end: Math.max(end, l.end), words, text };
  });
}

const CALLOUT_SKIP = new Set(['the', 'and', 'but', 'for', 'was', 'were', 'are', 'has', 'had', 'have', 'that', 'this', 'with', 'from', 'than', 'then', 'into', 'its', 'his', 'her', 'their', 'our', 'you', 'they', 'them', 'who', 'which', 'what', 'when', 'where', 'just', 'also', 'not']);

/**
 * Keyword callouts (documentary style): instead of running subtitles, the
 * strongest word of a sentence — a number with its unit, a name, a strong
 * word — pops up on its own for ~2 s, never closer than `minGap` seconds.
 * Uses the transcript's own word times.
 */
export function toCallouts(lines: CapLine[], minGap = 2.6, blocked: [number, number][] = []): CapLine[] {
  const free = (t: number) => !blocked.some(([a, b]) => t + 1.2 > a && t < b);
  const picked: { start: number; words: CapWord[] }[] = [];
  let lastStart = -1e9;
  // neighbours are looked up across line breaks ("1500 | kilometres")
  const flat = lines.flatMap((l) => l.words);
  let base = 0;
  for (const l of lines) {
    const off = base; base += l.words.length;
    let best = -1, score = 0;
    l.words.forEach((w, i) => {
      const c = cleanWord(w.text);
      if (!w.key || !c || !free(w.start)) return;
      const sc = (/\d/.test(c) ? 3 : 0) + Math.min(c.length, 10) / 10 + (i > 0 && /^\p{Lu}/u.test(c) ? 1 : 0);
      if (sc > score) { score = sc; best = i; }
    });
    if (best < 0) continue;
    const w = l.words[best];
    if (w.start - lastStart < minGap) continue;
    const word = (x: CapWord, key: boolean): CapWord => ({ ...x, text: cleanWord(x.text), key });
    const parts = [word(w, true)];
    const nx = flat[off + best + 1], pv = flat[off + best - 1];
    const ok = (x?: CapWord) => !!x && /^\p{L}{3,}$/u.test(cleanWord(x.text)) && !CALLOUT_SKIP.has(cleanWord(x.text).toLowerCase());
    if (/^\d/.test(parts[0].text) && ok(nx)) parts.push(word(nx!, false));
    else if (pv && /^\d/.test(cleanWord(pv.text))) parts.unshift(word(pv, false));
    picked.push({ start: parts[0].start, words: parts });
    lastStart = parts[0].start;
  }
  return picked.map((p, i) => {
    const next = picked[i + 1]?.start ?? Infinity;
    const end = Math.max(p.start + 1.2, Math.min(p.start + 2.2, next - 0.05));
    return { index: i, start: p.start, end, words: p.words.map((x) => ({ ...x, start: p.start, end })), text: p.words.map((x) => x.text).join(' ') };
  });
}

export function lineAt(lines: CapLine[], t: number): CapLine | null {
  let lo = 0, hi = lines.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const l = lines[mid];
    if (t < l.start) hi = mid - 1;
    else if (t >= l.end) lo = mid + 1;
    else return l;
  }
  return null;
}

// ─── SRT ─────────────────────────────────────────────────────────

const srtTime = (s: number) => {
  const ms = Math.max(0, Math.round(s * 1000));
  const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), sec = Math.floor((ms % 60000) / 1000), r = ms % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')},${String(r).padStart(3, '0')}`;
};

/** SRT text. `mapTime` lets silence-removed exports shift captions to output time. */
export function linesToSrt(lines: CapLine[], mapTime: (t: number) => number = (t) => t): string {
  return lines.map((l, i) => `${i + 1}\n${srtTime(mapTime(l.start))} --> ${srtTime(mapTime(l.end))}\n${l.text}\n`).join('\n');
}

// ─── Drawing ─────────────────────────────────────────────────────

const easeOutBack = (t: number) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);

function roundRect(ctx: Ctx2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, h / 2, w / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** Draw the caption active at `time`. Same code for preview and export. */
export function drawCaptions(ctx: Ctx2D, time: number, lines: CapLine[], st: CaptionStyleDef, W: number, H: number, animate = true): void {
  const short = Math.min(W, H);
  const portrait = H > W;
  if (st.letterbox) {
    ctx.save(); ctx.fillStyle = '#000';
    const bar = Math.round(H * 0.1);
    ctx.fillRect(0, 0, W, bar); ctx.fillRect(0, H - bar, W, bar); ctx.restore();
  }
  const line = lineAt(lines, time);
  if (!line) return;
  const anim = animate ? st.anim : 'none';
  const fontPx = Math.round(st.size * short * (portrait ? 1.05 : 1));
  // Reverse visual word order only for real RTL script (Urdu/Arabic). Roman Urdu stays left-to-right.
  const rtl = hasRtl(line.text);
  ctx.save();
  ctx.font = `${st.italic ? 'italic ' : ''}${st.weight} ${fontPx}px ${st.font}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  (ctx as any).direction = rtl ? 'rtl' : 'ltr';

  const tLocal = time - line.start;
  const lineDur = Math.max(0.01, line.end - line.start);
  let words = line.words.map((w) => ({ ...w, text: st.uppercase ? w.text.toUpperCase() : w.text }));
  if (rtl) words = [...words].reverse();

  // Typewriter: reveal characters progressively.
  let charBudget = Infinity;
  if (anim === 'typewriter') {
    const total = words.reduce((n, w) => n + w.text.length + 1, 0);
    charBudget = Math.floor(total * clamp01(tLocal / Math.max(0.3, lineDur * 0.6)));
  }

  // Layout rows within 86% of the width.
  const space = ctx.measureText(' ').width;
  const maxW = W * (st.letterbox ? 0.8 : 0.86);
  const widths = words.map((w) => ctx.measureText(w.text).width);
  const rows: number[][] = [[]];
  let rowW = 0;
  words.forEach((_, i) => {
    const add = widths[i] + (rows[rows.length - 1].length ? space : 0);
    if (rowW + add > maxW && rows[rows.length - 1].length) { rows.push([]); rowW = 0; }
    rows[rows.length - 1].push(i);
    rowW += widths[i] + (rows[rows.length - 1].length > 1 ? space : 0);
  });
  const lineH = fontPx * 1.22;
  const blockH = rows.length * lineH;
  let cy: number;
  if (st.letterbox) cy = H - H * 0.05;
  else if (anim === 'ticker') cy = H - H * (portrait ? 0.2 : 0.09);
  else if (st.position === 'center') cy = H * 0.5;
  else if (st.position === 'top') cy = H * (portrait ? 0.18 : 0.14) + blockH / 2;
  else cy = H * (portrait ? 0.72 : 0.84) - blockH / 2 + lineH / 2;
  const top = cy - blockH / 2;

  // Line-level animation
  let lineAlpha = 1, lineScale = 1, lineDx = 0;
  if (anim === 'fade') {
    lineAlpha = Math.min(clamp01(tLocal / 0.2), clamp01((line.end - time) / 0.2));
  } else if (anim === 'pop') {
    lineScale = 0.75 + 0.25 * easeOutBack(clamp01(tLocal / 0.2));
  } else if (anim === 'ticker') {
    lineDx = W * 0.6 * (1 - clamp01(tLocal / 0.35)) ** 2;
  }

  // Background block
  const rowWidths = rows.map((r) => r.reduce((s, i, k) => s + widths[i] + (k ? space : 0), 0));
  const blockW = Math.max(...rowWidths);
  ctx.globalAlpha = lineAlpha;
  ctx.translate(W / 2 + lineDx, cy);
  ctx.scale(lineScale, lineScale);
  ctx.translate(-W / 2, -cy);
  if (anim === 'ticker') {
    ctx.fillStyle = st.bgColor;
    ctx.fillRect(0, top - fontPx * 0.35, W, blockH + fontPx * 0.7);
    ctx.fillStyle = '#ffffff';
    const tag = 'BREAKING';
    ctx.save(); ctx.font = `900 ${Math.round(fontPx * 0.8)}px ${SANS}`;
    const tw = ctx.measureText(tag).width + fontPx;
    ctx.fillRect(0, top - fontPx * 0.35, tw, blockH + fontPx * 0.7);
    ctx.fillStyle = st.bgColor; ctx.fillText(tag, fontPx * 0.5, cy); ctx.restore();
  } else if (st.bg === 'box' || st.bg === 'pill') {
    const padX = fontPx * (st.bg === 'pill' ? 0.7 : 0.45), padY = fontPx * 0.22;
    ctx.fillStyle = st.bgColor;
    roundRect(ctx, W / 2 - blockW / 2 - padX, top - padY, blockW + padX * 2, blockH + padY * 2, st.bg === 'pill' ? fontPx : fontPx * 0.18);
    ctx.fill();
  }

  const emojiWord = st.emoji ? line.words.find((w) => w.key && emojiFor(w.text) && time >= w.start - 0.05) : undefined;
  let charsUsed = 0;
  rows.forEach((row, r) => {
    let x = W / 2 - rowWidths[r] / 2;
    if (anim === 'ticker') x = Math.max(x, fontPx * 6);
    const y = top + r * lineH + lineH / 2;
    row.forEach((i, k) => {
      if (k) x += space;
      const w = words[i];
      const active = time >= w.start && time < w.end;
      const spoken = time >= w.end;
      let text = w.text;
      if (charsUsed >= charBudget) return;
      if (charsUsed + text.length > charBudget) text = text.slice(0, charBudget - charsUsed);
      charsUsed += w.text.length + 1;

      let fill = st.color;
      if (st.keywordColor && w.key) fill = st.keywordColor;
      if ((anim === 'karaoke' && (active || spoken)) || ((anim === 'word-pop' || anim === 'bounce') && active)) fill = st.highlight;

      let sc = 1, dy = 0, alpha = 1;
      if (anim === 'word-pop') {
        if (active) sc = 1 + 0.18 * (1 - clamp01((time - w.start) / 0.25)) + 0.06;
        if (time < w.start) alpha = 0.55;
      } else if (anim === 'bounce') {
        const p = clamp01((time - w.start + 0.12) / 0.3);
        if (time < w.start - 0.12) alpha = 0;
        else { dy = -fontPx * 0.5 * (1 - easeOutBack(p)); sc = 0.8 + 0.2 * easeOutBack(p); }
      }
      const ww = widths[i];
      ctx.save();
      ctx.globalAlpha = lineAlpha * alpha;
      ctx.translate(x + ww / 2, y + dy);
      ctx.scale(sc, sc);
      ctx.translate(-ww / 2, 0);
      if (st.bg === 'word' && active) {
        ctx.fillStyle = st.bgColor;
        roundRect(ctx, -fontPx * 0.15, -fontPx * 0.6, ww + fontPx * 0.3, fontPx * 1.2, fontPx * 0.2); ctx.fill();
      }
      if (st.shadow3d) {
        ctx.fillStyle = '#000';
        for (let d = Math.round(fontPx * 0.08); d > 0; d -= 1) ctx.fillText(text, d, d);
      }
      if (st.shadow && !st.glow) { ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = fontPx * 0.18; ctx.shadowOffsetY = fontPx * 0.05; }
      if (st.glow) { ctx.shadowColor = st.highlight; ctx.shadowBlur = fontPx * (active ? 0.6 : 0.35); }
      if (st.strokeWidth > 0) {
        ctx.lineJoin = 'round';
        ctx.lineWidth = fontPx * st.strokeWidth;
        ctx.strokeStyle = st.stroke;
        ctx.strokeText(text, 0, 0);
      }
      ctx.shadowColor = 'transparent';
      if (st.glow) { ctx.shadowColor = st.highlight; ctx.shadowBlur = fontPx * 0.25; }
      if (st.gradient) {
        const g = ctx.createLinearGradient(0, -fontPx / 2, 0, fontPx / 2);
        g.addColorStop(0, st.gradient[0]); g.addColorStop(1, st.gradient[1]);
        ctx.fillStyle = g;
      } else ctx.fillStyle = fill;
      if (anim === 'glitch' && time - w.start < 0.18 && time >= w.start) {
        const o = fontPx * 0.06;
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(255,0,80,0.8)'; ctx.fillText(text, -o, 0);
        ctx.fillStyle = 'rgba(0,220,255,0.8)'; ctx.fillText(text, o, 0);
        ctx.restore();
      }
      ctx.fillText(text, 0, 0);
      ctx.restore();
      x += ww;
    });
  });
  if (emojiWord) {
    const e = emojiFor(emojiWord.text)!;
    const p = clamp01((time - emojiWord.start) / 0.25);
    ctx.save();
    ctx.globalAlpha = lineAlpha;
    ctx.font = `${Math.round(fontPx * 1.3 * (0.6 + 0.4 * easeOutBack(p)))}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(e, W / 2, top - fontPx * 0.9);
    ctx.restore();
  }
  ctx.restore();
}

/** Plain-text version of a line (for the editor list). */
export function lineLabel(l: CapLine): string {
  return l.words.map((w) => cleanWord(w.text) ? w.text : '').join(' ').trim();
}
