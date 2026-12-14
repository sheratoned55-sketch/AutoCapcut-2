// Export-time audio mix. Never re-times the voice or the transcript: silence
// removal is a non-destructive time remap (source → output) applied equally to
// picture and sound; music, ducking and SFX are layered on top. Mixing happens
// chunk-by-chunk inside the encoder loop, so no second full-length buffer.
import { AudioMixSettings, TranscriptWord } from '../types';
import { rng } from './text';

export const DEFAULT_AUDIO_MIX: AudioMixSettings = {
  voiceVolume: 1, musicVolume: 0.25, duck: true, duckStrength: 0.7,
  sfx: { whoosh: false, reveal: false, click: false, volume: 0.6 }, noiseClean: false,
};

// ─── Silence detection + remap ──────────────────────────────────

/** Silent stretches longer than `minGap` (seconds), shrunk by a small pad so speech is never clipped. */
export function computeSilenceCuts(buf: AudioBuffer, thresholdDb: number, minGap: number): { start: number; end: number }[] {
  const sr = buf.sampleRate;
  const ch0 = buf.getChannelData(0);
  const ch1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : null;
  const win = Math.max(1, Math.floor(sr * 0.02));
  const thr = Math.pow(10, thresholdDb / 20);
  const cuts: { start: number; end: number }[] = [];
  let runStart = -1;
  const pad = 0.12;
  const total = ch0.length;
  for (let i = 0; i < total; i += win) {
    const e = Math.min(total, i + win);
    let sum = 0;
    for (let j = i; j < e; j++) { const v = ch1 ? (ch0[j] + ch1[j]) * 0.5 : ch0[j]; sum += v * v; }
    const rms = Math.sqrt(sum / (e - i));
    if (rms < thr) { if (runStart < 0) runStart = i; }
    else if (runStart >= 0) {
      const s = runStart / sr, en = i / sr;
      if (en - s >= minGap) cuts.push({ start: s + pad, end: en - pad });
      runStart = -1;
    }
  }
  if (runStart >= 0) {
    const s = runStart / sr, en = total / sr;
    if (en - s >= minGap) cuts.push({ start: s + pad, end: en });
  }
  return cuts.filter((c) => c.end - c.start > 0.05);
}

export class TimeRemap {
  readonly keeps: { srcStart: number; srcEnd: number; outStart: number }[] = [];
  readonly outDuration: number;
  readonly identity: boolean;
  constructor(total: number, cuts: { start: number; end: number }[] = []) {
    const sorted = [...cuts].filter((c) => c.end > c.start).sort((a, b) => a.start - b.start);
    let pos = 0, out = 0;
    for (const c of sorted) {
      const s = Math.max(pos, Math.min(c.start, total)), e = Math.max(s, Math.min(c.end, total));
      if (s > pos) { this.keeps.push({ srcStart: pos, srcEnd: s, outStart: out }); out += s - pos; }
      pos = Math.max(pos, e);
    }
    if (pos < total) { this.keeps.push({ srcStart: pos, srcEnd: total, outStart: out }); out += total - pos; }
    if (!this.keeps.length) this.keeps.push({ srcStart: 0, srcEnd: total, outStart: 0 });
    this.outDuration = out || total;
    this.identity = sorted.length === 0;
  }
  private findOut(t: number) {
    let lo = 0, hi = this.keeps.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (this.keeps[mid].outStart <= t) lo = mid; else hi = mid - 1; }
    return this.keeps[lo];
  }
  outToSrc(t: number): number {
    if (this.identity) return t;
    const k = this.findOut(t);
    return Math.min(k.srcEnd, k.srcStart + (t - k.outStart));
  }
  srcToOut(t: number): number {
    if (this.identity) return t;
    for (const k of this.keeps) {
      if (t < k.srcStart) return k.outStart;
      if (t <= k.srcEnd) return k.outStart + (t - k.srcStart);
    }
    return this.outDuration;
  }
  /** If `t` is inside a cut, the source time where playback should resume. */
  skipTarget(t: number): number | null {
    if (this.identity) return null;
    for (const k of this.keeps) {
      if (t < k.srcStart - 0.01) return k.srcStart;
      if (t <= k.srcEnd) return null;
    }
    return null;
  }
}

// ─── SFX synthesis — every sound is generated in-app (no sample files) ───

export const SFX_LIBRARY = [
  // Transitions
  { id: 'whoosh', name: 'Whoosh', cat: 'Transitions' },
  { id: 'swoosh-fast', name: 'Fast Swoosh', cat: 'Transitions' },
  { id: 'swoosh-up', name: 'Swoosh Up', cat: 'Transitions' },
  { id: 'wind', name: 'Wind Pass', cat: 'Transitions' },
  { id: 'swell', name: 'Reverse Swell', cat: 'Transitions' },
  { id: 'glitch', name: 'Glitch', cat: 'Transitions' },
  { id: 'record-scratch', name: 'Record Scratch', cat: 'Transitions' },
  // Impacts & tension
  { id: 'impact', name: 'Cinematic Impact', cat: 'Impacts' },
  { id: 'boom', name: 'Deep Boom', cat: 'Impacts' },
  { id: 'bass-drop', name: 'Bass Drop', cat: 'Impacts' },
  { id: 'stinger', name: 'Orchestral Stinger', cat: 'Impacts' },
  { id: 'drum', name: 'Drum Hit', cat: 'Impacts' },
  { id: 'thunder', name: 'Thunder', cat: 'Impacts' },
  { id: 'riser', name: 'Tension Riser', cat: 'Tension' },
  { id: 'tension-drone', name: 'Tension Drone', cat: 'Tension' },
  { id: 'heartbeat', name: 'Heartbeat', cat: 'Tension' },
  { id: 'clock-tick', name: 'Clock Tick-Tock', cat: 'Tension' },
  // Text & UI
  { id: 'click', name: 'Click', cat: 'Text & UI' },
  { id: 'pop', name: 'Pop', cat: 'Text & UI' },
  { id: 'bubble', name: 'Bubble Pop', cat: 'Text & UI' },
  { id: 'ding', name: 'Ding', cat: 'Text & UI' },
  { id: 'reveal', name: 'Shimmer Reveal', cat: 'Text & UI' },
  { id: 'sparkle', name: 'Sparkle', cat: 'Text & UI' },
  { id: 'beep', name: 'Data Beep', cat: 'Text & UI' },
  { id: 'cash', name: 'Cash Register', cat: 'Text & UI' },
  // Foley
  { id: 'typewriter', name: 'Typewriter Key', cat: 'Foley' },
  { id: 'keyboard', name: 'Keyboard Typing', cat: 'Foley' },
  { id: 'shutter', name: 'Camera Shutter', cat: 'Foley' },
  { id: 'paper', name: 'Paper Rustle', cat: 'Foley' },
  { id: 'page-turn', name: 'Page Turn', cat: 'Foley' },
  { id: 'marker', name: 'Marker Scribble', cat: 'Foley' },
  // ── v2.4: 28 more, studio-style layered synthesis ──
  { id: 'whoosh-soft', name: 'Soft Whoosh (subtle cut)', cat: 'Transitions' },
  { id: 'whoosh-heavy', name: 'Heavy Cinematic Whoosh', cat: 'Transitions' },
  { id: 'swipe', name: 'Quick Swipe', cat: 'Transitions' },
  { id: 'zoom-whoosh', name: 'Zoom Whoosh (doppler)', cat: 'Transitions' },
  { id: 'reverse-cymbal', name: 'Reverse Cymbal', cat: 'Transitions' },
  { id: 'transition-hit', name: 'Whoosh + Hit', cat: 'Transitions' },
  { id: 'tape-stop', name: 'Tape Stop', cat: 'Transitions' },
  { id: 'braam', name: 'Trailer Braam', cat: 'Impacts' },
  { id: 'sub-drop', name: 'Sub Drop', cat: 'Impacts' },
  { id: 'cinematic-hit', name: 'Cinematic Hit (layered)', cat: 'Impacts' },
  { id: 'metal-hit', name: 'Metal Hit', cat: 'Impacts' },
  { id: 'slam', name: 'Text Slam', cat: 'Impacts' },
  { id: 'thud', name: 'Low Thud', cat: 'Impacts' },
  { id: 'riser-short', name: 'Short Riser', cat: 'Tension' },
  { id: 'tension-strings', name: 'Tension Strings', cat: 'Tension' },
  { id: 'ghost-whisper', name: 'Ghost Whisper', cat: 'Tension' },
  { id: 'radio-static', name: 'Radio Static', cat: 'Tension' },
  { id: 'text-pop', name: 'Text Pop (soft)', cat: 'Text & UI' },
  { id: 'type-click', name: 'Type Click', cat: 'Text & UI' },
  { id: 'blip', name: 'UI Blip', cat: 'Text & UI' },
  { id: 'notification', name: 'Notification', cat: 'Text & UI' },
  { id: 'chime', name: 'Bright Chime', cat: 'Text & UI' },
  { id: 'magic', name: 'Magic Shimmer', cat: 'Text & UI' },
  { id: 'camera-flash', name: 'Camera Flash', cat: 'Foley' },
  { id: 'mouse-click', name: 'Mouse Click', cat: 'Foley' },
  { id: 'film-projector', name: 'Film Projector', cat: 'Foley' },
  { id: 'water-drop', name: 'Water Drop', cat: 'Foley' },
  { id: 'paper-slide', name: 'Paper Slide', cat: 'Foley' },
] as const;
export const SFX_CATEGORIES = ['Transitions', 'Impacts', 'Tension', 'Text & UI', 'Foley'] as const;
/** Seconds of pre-roll so the sound's peak lands on the event. */
export const SFX_LEAD: Record<string, number> = {
  whoosh: 0.18, 'swoosh-fast': 0.12, 'swoosh-up': 0.3, wind: 0.6, swell: 1.4, riser: 2.3, 'tension-drone': 0.2,
  'whoosh-soft': 0.2, 'whoosh-heavy': 0.55, swipe: 0.1, 'zoom-whoosh': 0.42, 'reverse-cymbal': 1.15, 'transition-hit': 0.34, 'riser-short': 0.95, 'camera-flash': 0.3,
};
/** Relative loudness so every sound sits right under the voice. */
const SFX_GAIN: Record<string, number> = {
  'tension-drone': 0.5, wind: 0.6, thunder: 0.8, heartbeat: 0.9, keyboard: 0.7, 'clock-tick': 0.7, sparkle: 0.7, marker: 0.6, beep: 0.5, click: 0.8,
  'whoosh-soft': 0.55, 'ghost-whisper': 0.5, 'radio-static': 0.4, 'film-projector': 0.45, 'tension-strings': 0.5, 'type-click': 0.5, 'text-pop': 0.65,
  'mouse-click': 0.6, blip: 0.55, notification: 0.6, 'water-drop': 0.7, 'paper-slide': 0.6,
};
export type SfxKind = (typeof SFX_LIBRARY)[number]['id'];

const sfxCache = new Map<string, Float32Array>();

export function synthSfx(kind: SfxKind | string, sr: number): Float32Array {
  const key = `${kind}@${sr}`;
  const hit = sfxCache.get(key);
  if (hit) return hit;
  const out = synth(kind, sr);
  // normalise peak to 0.8 so every sound sits at a similar level
  let peak = 0;
  for (let i = 0; i < out.length; i++) peak = Math.max(peak, Math.abs(out[i]));
  const target = 0.8 * (SFX_GAIN[kind] ?? 1);
  if (peak > 0) for (let i = 0; i < out.length; i++) out[i] *= target / peak;
  sfxCache.set(key, out);
  return out;
}

/** RBJ biquad (lp / hp / bp) with per-call coefficient updates — used for swept, studio-like noise. */
function biquad(sr: number) {
  let b0 = 1, b1 = 0, b2 = 0, a1 = 0, a2 = 0, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return {
    set(type: 'lp' | 'hp' | 'bp', f: number, q: number) {
      const w = (2 * Math.PI * Math.min(f, sr * 0.45)) / sr, cs = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
      if (type === 'lp') { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = (1 - cs) / 2; }
      else if (type === 'hp') { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = (1 + cs) / 2; }
      else { b0 = al; b1 = 0; b2 = -al; }
      a1 = -2 * cs; a2 = 1 - al;
      b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
    },
    run(x: number) { const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; },
  };
}

function synth(kind: string, sr: number): Float32Array {
  const r = rng(kind.length * 101 + kind.charCodeAt(0));
  const buf = (sec: number) => new Float32Array(Math.floor(sr * sec));
  const TAU = Math.PI * 2;
  switch (kind) {
    case 'click': {
      const out = buf(0.05);
      for (let i = 0; i < out.length; i++) { const env = Math.exp(-i / (sr * 0.006)); out[i] = (Math.sin(TAU * 2200 * (i / sr)) * 0.6 + (r() - 0.5) * 0.4) * env; }
      return out;
    }
    case 'reveal': {
      const out = buf(0.9);
      for (let i = 0; i < out.length; i++) {
        const t = i / sr, p = t / 0.9, env = Math.min(1, t / 0.05) * Math.pow(1 - p, 2), f = 440 + 660 * p;
        out[i] = (Math.sin(TAU * f * t) * 0.35 + Math.sin(TAU * f * 1.5 * t) * 0.2 + Math.sin(TAU * f * 2 * t) * 0.1) * env;
      }
      return out;
    }
    case 'impact': case 'boom': case 'drum': {
      const len = kind === 'boom' ? 2.2 : kind === 'impact' ? 1.6 : 0.5;
      const out = buf(len);
      const f0 = kind === 'boom' ? 70 : kind === 'impact' ? 95 : 140;
      let ph = 0, lp = 0;
      for (let i = 0; i < out.length; i++) {
        const t = i / sr;
        const f = f0 * (1 + 2.5 * Math.exp(-t * 18)); // pitch drop
        ph += (TAU * f) / sr;
        const body = Math.sin(ph) * Math.exp(-t * (kind === 'drum' ? 9 : kind === 'boom' ? 1.8 : 2.6));
        const n = r() * 2 - 1;
        lp += 0.08 * (n - lp);
        const crack = (kind === 'drum' ? n : lp * 3) * Math.exp(-t * (kind === 'drum' ? 30 : 7)) * (kind === 'boom' ? 0.4 : 0.9);
        out[i] = Math.tanh((body + crack) * 1.6);
      }
      return out;
    }
    case 'riser': {
      const out = buf(2.4);
      let lp = 0, ph = 0;
      for (let i = 0; i < out.length; i++) {
        const t = i / sr, p = t / 2.4;
        const env = Math.pow(p, 2.2) * (p > 0.97 ? (1 - p) / 0.03 : 1);
        const a = 0.01 + 0.25 * p;
        lp += a * ((r() * 2 - 1) - lp);
        ph += (TAU * (200 + 1400 * p * p)) / sr;
        out[i] = (lp * 0.8 + Math.sin(ph) * 0.25) * env;
      }
      return out;
    }
    case 'shutter': {
      const out = buf(0.22);
      for (let i = 0; i < out.length; i++) {
        const t = i / sr;
        const c1 = Math.exp(-t * 300), c2 = t > 0.09 ? Math.exp(-(t - 0.09) * 260) : 0;
        out[i] = (r() * 2 - 1) * (c1 + c2 * 0.8) + Math.sin(TAU * 900 * t) * c1 * 0.3;
      }
      return out;
    }
    case 'typewriter': {
      const out = buf(0.12);
      for (let i = 0; i < out.length; i++) {
        const t = i / sr, e = Math.exp(-t * 120);
        out[i] = ((r() * 2 - 1) * 0.7 + Math.sin(TAU * 3200 * t) * 0.3) * e + (t > 0.05 ? Math.sin(TAU * 180 * t) * Math.exp(-(t - 0.05) * 60) * 0.5 : 0);
      }
      return out;
    }
    case 'heartbeat': {
      const out = buf(1.0);
      const beat = (t: number) => (t < 0 ? 0 : Math.sin(TAU * 55 * t) * Math.exp(-t * 14));
      for (let i = 0; i < out.length; i++) { const t = i / sr; out[i] = Math.tanh((beat(t) + beat(t - 0.24) * 0.75) * 2); }
      return out;
    }
    case 'glitch': {
      const out = buf(0.4);
      let hold = 0, v = 0;
      for (let i = 0; i < out.length; i++) {
        if (hold-- <= 0) { hold = Math.floor(sr * (0.004 + r() * 0.02)); v = (r() * 2 - 1) * (r() < 0.3 ? 0 : 1); }
        const t = i / sr;
        out[i] = (Math.sign(Math.sin(TAU * (300 + 1200 * r()) * t)) * 0.3 + v * 0.7) * (1 - t / 0.4);
      }
      return out;
    }
    case 'ding': {
      const out = buf(1.4);
      for (let i = 0; i < out.length; i++) {
        const t = i / sr, e = Math.exp(-t * 3.2) * Math.min(1, t / 0.003);
        out[i] = (Math.sin(TAU * 1320 * t) * 0.6 + Math.sin(TAU * 2640 * t) * 0.25 + Math.sin(TAU * 3960 * t) * 0.1) * e;
      }
      return out;
    }
    case 'paper': {
      const out = buf(0.6);
      let hp = 0, prev = 0;
      for (let i = 0; i < out.length; i++) {
        const t = i / sr, p = t / 0.6;
        const n = r() * 2 - 1;
        hp = 0.9 * (hp + n - prev); prev = n;
        const crinkle = r() < 0.02 ? 3 : 1;
        out[i] = hp * Math.sin(Math.PI * p) * 0.5 * crinkle;
      }
      return out;
    }
    case 'pop': case 'bubble': {
      const out = buf(kind === 'pop' ? 0.09 : 0.14);
      let ph = 0;
      for (let i = 0; i < out.length; i++) {
        const t = i / sr, p = i / out.length;
        const f = kind === 'pop' ? 900 - 600 * p : 300 + 1100 * Math.pow(p, 0.6);
        ph += (TAU * f) / sr;
        out[i] = Math.sin(ph) * Math.exp(-t * (kind === 'pop' ? 45 : 22)) * Math.min(1, t / 0.002);
      }
      return out;
    }
    case 'swoosh-up': case 'wind': case 'swell': {
      const len = kind === 'wind' ? 2.2 : kind === 'swell' ? 1.5 : 0.5;
      const out = buf(len);
      let lp = 0, bp = 0;
      for (let i = 0; i < out.length; i++) {
        const p = i / out.length;
        const env = kind === 'swell' ? Math.pow(p, 2.5) * (p > 0.97 ? (1 - p) / 0.03 : 1)
          : kind === 'wind' ? Math.sin(Math.PI * p) ** 1.5 * (0.7 + 0.3 * Math.sin(p * 17))
          : Math.pow(Math.sin(Math.PI * Math.min(1, p * 1.1)), 2) * (0.4 + 0.6 * p);
        const fc = kind === 'wind' ? 400 + 900 * Math.sin(p * 9) ** 2 : kind === 'swell' ? 1500 + 6000 * p : 300 + 6000 * p * p;
        const a = Math.min(0.99, (TAU * fc) / sr);
        lp += a * ((r() * 2 - 1) - lp); bp += a * (lp - bp);
        out[i] = (kind === 'swell' ? lp : lp - bp) * env;
      }
      return out;
    }
    case 'cash': {
      const out = buf(1.1);
      for (let i = 0; i < out.length; i++) {
        const t = i / sr;
        const bell = (Math.sin(TAU * 2500 * t) * 0.5 + Math.sin(TAU * 3740 * t) * 0.3 + Math.sin(TAU * 5020 * t) * 0.15) * Math.exp(-t * 3.5) * (t > 0.12 ? 1 : 0);
        const coins = (r() * 2 - 1) * Math.exp(-t * 9) * (r() < 0.08 ? 1.6 : 0.4) * (t < 0.4 ? 1 : 0);
        const drawer = t < 0.1 ? (r() * 2 - 1) * (1 - t / 0.1) * 0.6 : 0;
        out[i] = bell + coins * 0.5 + drawer;
      }
      return out;
    }
    case 'page-turn': {
      const out = buf(0.55);
      let hp = 0, prev = 0;
      for (let i = 0; i < out.length; i++) {
        const p = i / out.length;
        const n = r() * 2 - 1; hp = 0.85 * (hp + n - prev); prev = n;
        out[i] = hp * (Math.exp(-Math.pow((p - 0.25) / 0.12, 2)) + 0.7 * Math.exp(-Math.pow((p - 0.65) / 0.1, 2)));
      }
      return out;
    }
    case 'record-scratch': {
      const out = buf(0.6);
      let ph = 0;
      for (let i = 0; i < out.length; i++) {
        const t = i / sr;
        const speed = Math.sin(TAU * 3.2 * t) * (1 - t / 0.6);
        ph += (TAU * (200 + 900 * Math.abs(speed))) / sr;
        out[i] = (((ph / TAU) % 1) * 2 - 1) * 0.5 * Math.abs(speed) + (r() * 2 - 1) * 0.3 * Math.abs(speed);
      }
      return out;
    }
    case 'bass-drop': {
      const out = buf(1.4);
      let ph = 0;
      for (let i = 0; i < out.length; i++) {
        const t = i / sr;
        ph += (TAU * (130 * Math.exp(-t * 1.6) + 32)) / sr;
        out[i] = Math.tanh(Math.sin(ph) * 2.2) * Math.exp(-t * 1.2) * Math.min(1, t / 0.01);
      }
      return out;
    }
    case 'stinger': {
      const out = buf(1.6);
      const notes = [220, 261.6, 329.6, 440, 523.2];
      for (let i = 0; i < out.length; i++) {
        const t = i / sr;
        let v = 0;
        for (const f of notes) for (let h = 1; h <= 4; h++) v += Math.sin(TAU * f * h * t + h) / (h * h);
        const env = Math.min(1, t / 0.008) * Math.exp(-t * 2.4);
        const boom = Math.sin(TAU * 55 * t) * Math.exp(-t * 4);
        out[i] = Math.tanh((v * 0.25 * env + boom * 0.8 + (t < 0.05 ? (r() * 2 - 1) * (1 - t / 0.05) : 0)) * 1.3);
      }
      return out;
    }
    case 'clock-tick': {
      const out = buf(1.0);
      const tick = (t: number, f: number) => (t < 0 ? 0 : Math.sin(TAU * f * t) * Math.exp(-t * 300) + (r() * 2 - 1) * Math.exp(-t * 600) * 0.4);
      for (let i = 0; i < out.length; i++) { const t = i / sr; out[i] = tick(t, 4200) + tick(t - 0.5, 2800); }
      return out;
    }
    case 'sparkle': {
      const out = buf(1.2);
      const blips = Array.from({ length: 14 }, () => ({ at: r() * 0.8, f: 3000 + r() * 5000 }));
      for (let i = 0; i < out.length; i++) {
        const t = i / sr;
        let v = 0;
        for (const b of blips) if (t >= b.at) v += Math.sin(TAU * b.f * (t - b.at)) * Math.exp(-(t - b.at) * 18);
        out[i] = v * (1 - t / 1.2);
      }
      return out;
    }
    case 'thunder': {
      const out = buf(3.2);
      let lp = 0, lp2 = 0;
      for (let i = 0; i < out.length; i++) {
        const t = i / sr;
        lp += 0.02 * ((r() * 2 - 1) - lp); lp2 += 0.05 * (lp - lp2);
        const crack = t < 0.15 ? (r() * 2 - 1) * (1 - t / 0.15) * 0.6 : 0;
        const env = Math.min(1, t / 0.05) * Math.exp(-t * 0.9) * (0.6 + 0.4 * Math.sin(t * 7) ** 2);
        out[i] = lp2 * 8 * env + crack;
      }
      return out;
    }
    case 'beep': {
      const out = buf(0.3);
      for (let i = 0; i < out.length; i++) { const t = i / sr; out[i] = Math.sin(TAU * 1000 * t) * (t < 0.12 || (t > 0.17 && t < 0.29) ? 1 : 0) * 0.8; }
      return out;
    }
    case 'keyboard': {
      const out = buf(1.2);
      let at = 0.02;
      while (at < 1.1) {
        const a = Math.floor(at * sr);
        for (let k = 0; k < sr * 0.04 && a + k < out.length; k++) { const t = k / sr; out[a + k] += ((r() * 2 - 1) * 0.6 + Math.sin(TAU * 2600 * t) * 0.3) * Math.exp(-t * 160); }
        at += 0.07 + r() * 0.09;
      }
      return out;
    }
    case 'marker': {
      const out = buf(0.7);
      let bp = 0, lp = 0;
      for (let i = 0; i < out.length; i++) {
        const t = i / sr;
        lp += 0.3 * ((r() * 2 - 1) - lp); bp += 0.3 * (lp - bp);
        out[i] = (lp - bp) * (0.5 + 0.5 * Math.sin(TAU * 11 * t) ** 2) * Math.sin(Math.PI * t / 0.7);
      }
      return out;
    }
    case 'tension-drone': {
      const out = buf(4);
      let lp = 0;
      for (let i = 0; i < out.length; i++) {
        const t = i / sr, p = t / 4;
        lp += 0.01 * ((r() * 2 - 1) - lp);
        const v = Math.sin(TAU * 55 * t) + Math.sin(TAU * 58.3 * t) * 0.8 + Math.sin(TAU * 82.4 * t + Math.sin(t)) * 0.5 + lp * 3;
        out[i] = v * Math.sin(Math.PI * p) ** 0.8 * 0.5;
      }
      return out;
    }
    // ── v2.4 sounds ──
    case 'whoosh-soft': case 'whoosh-heavy': case 'swipe': case 'zoom-whoosh': case 'reverse-cymbal': case 'transition-hit': {
      const len = kind === 'whoosh-heavy' ? 1.1 : kind === 'swipe' ? 0.26 : kind === 'zoom-whoosh' ? 0.8 : kind === 'reverse-cymbal' ? 1.25 : kind === 'transition-hit' ? 1.4 : 0.5;
      const out = buf(len);
      const bp = biquad(sr), hp = biquad(sr);
      let ph = 0, sub = 0;
      const peak = (SFX_LEAD[kind] ?? len / 2) / len;
      for (let i = 0; i < out.length; i++) {
        const t = i / sr, p = i / out.length;
        const rise = p < peak ? Math.pow(p / peak, 2) : Math.exp(-(p - peak) * (kind === 'reverse-cymbal' ? 60 : kind === 'transition-hit' ? 6 : 9));
        let n = r() * 2 - 1, v = 0;
        if (kind === 'reverse-cymbal') {
          if (i % 32 === 0) hp.set('hp', 5000, 0.7);
          v = hp.run(n) * (p < peak ? Math.pow(p / peak, 3) : Math.exp(-(p - peak) * 80));
        } else {
          const sweep = kind === 'whoosh-soft' ? 500 + 2200 * Math.sin(Math.PI * Math.min(1, p / (peak * 2))) : kind === 'swipe' ? 1800 + 7000 * p : kind === 'zoom-whoosh' ? 300 + 4200 * Math.sin(Math.PI * Math.min(1, p / (peak * 2))) : 200 + 3200 * Math.sin(Math.PI * Math.min(1, p / (peak * 2)));
          if (i % 32 === 0) bp.set('bp', sweep, kind === 'swipe' ? 1.4 : 0.9);
          v = bp.run(n) * 2.2 * rise;
          if (kind === 'zoom-whoosh') { ph += (TAU * (900 - 700 * p)) / sr; v += Math.sin(ph) * 0.18 * rise; }
          if (kind === 'whoosh-heavy' || kind === 'transition-hit') { sub += (TAU * 48) / sr; v += Math.sin(sub) * 0.5 * rise; }
        }
        if (kind === 'transition-hit' && t >= SFX_LEAD['transition-hit']) {
          const tt = t - SFX_LEAD['transition-hit'];
          ph += (TAU * (60 * (1 + 2 * Math.exp(-tt * 20)))) / sr;
          v += Math.tanh(Math.sin(ph) * 2.2) * Math.exp(-tt * 3.2) + n * Math.exp(-tt * 40) * 0.5;
        }
        out[i] = v;
      }
      return out;
    }
    case 'tape-stop': {
      const out = buf(0.85);
      let ph = 0;
      for (let i = 0; i < out.length; i++) {
        const t = i / sr, p = t / 0.85, sp = Math.pow(1 - p, 2);
        ph += (TAU * 220 * sp) / sr;
        const saw = ((ph / TAU) % 1) * 2 - 1;
        out[i] = (saw * 0.5 + Math.sin(ph * 0.5) * 0.5) * sp * Math.min(1, t / 0.01);
      }
      return out;
    }
    case 'braam': {
      const out = buf(2.4);
      const lp = biquad(sr);
      const ph = [0, 0, 0, 0];
      const fr = [55, 55.4, 110.3, 82.5];
      for (let i = 0; i < out.length; i++) {
        const t = i / sr;
        let v = 0;
        fr.forEach((f, k) => { ph[k] += (TAU * f) / sr; v += (((ph[k] / TAU) % 1) * 2 - 1) * (k === 2 ? 0.5 : 1); });
        if (i % 64 === 0) lp.set('lp', 300 + 1800 * Math.exp(-t * 1.4), 1.2);
        const env = Math.min(1, t / 0.04) * Math.exp(-t * 0.9);
        out[i] = Math.tanh(lp.run(v) * 1.8) * env;
      }
      return out;
    }
    case 'sub-drop': {
      const out = buf(1.8);
      let ph = 0;
      for (let i = 0; i < out.length; i++) { const t = i / sr; ph += (TAU * (30 + 70 * Math.exp(-t * 2.4))) / sr; out[i] = Math.sin(ph) * Math.min(1, t / 0.01) * Math.exp(-t * 1.3); }
      return out;
    }
    case 'cinematic-hit': case 'metal-hit': case 'slam': case 'thud': {
      const len = kind === 'cinematic-hit' ? 2.4 : kind === 'metal-hit' ? 1.6 : kind === 'slam' ? 0.7 : 0.4;
      const out = buf(len);
      const partials = kind === 'metal-hit' || kind === 'cinematic-hit' ? [523, 1187, 1913, 2771, 3907] : [];
      const lp = biquad(sr); lp.set('lp', kind === 'thud' ? 500 : 2500, 0.8);
      let ph = 0;
      for (let i = 0; i < out.length; i++) {
        const t = i / sr;
        const f0 = kind === 'thud' ? 70 : kind === 'slam' ? 75 : 50;
        ph += (TAU * f0 * (1 + 2.2 * Math.exp(-t * 25))) / sr;
        let v = Math.sin(ph) * Math.exp(-t * (kind === 'thud' ? 11 : kind === 'slam' ? 7 : 1.6)) * (kind === 'metal-hit' ? 0.3 : 1);
        v += lp.run(r() * 2 - 1) * Math.exp(-t * (kind === 'slam' ? 25 : 14)) * (kind === 'thud' ? 0.4 : 0.9);
        partials.forEach((f, k) => { v += Math.sin(TAU * f * t + k) * Math.exp(-t * (2.2 + k * 0.9)) * (kind === 'metal-hit' ? 0.35 : 0.12); });
        out[i] = Math.tanh(v * 1.5);
      }
      return out;
    }
    case 'riser-short': {
      const out = buf(1.0);
      const bp = biquad(sr); let ph = 0;
      for (let i = 0; i < out.length; i++) {
        const t = i / sr, p = t;
        if (i % 32 === 0) bp.set('bp', 400 + 6000 * p * p, 1.1);
        ph += (TAU * (300 + 1500 * p * p)) / sr;
        out[i] = (bp.run(r() * 2 - 1) * 1.8 + Math.sin(ph) * 0.2) * Math.pow(p, 2) * (p > 0.96 ? (1 - p) / 0.04 : 1);
      }
      return out;
    }
    case 'tension-strings': {
      const out = buf(2.6);
      const notes = [1244.5, 1318.5, 1396.9, 2489];
      for (let i = 0; i < out.length; i++) {
        const t = i / sr, p = t / 2.6;
        let v = 0;
        notes.forEach((f, k) => { const vib = 1 + 0.006 * Math.sin(TAU * (5.2 + k * 0.4) * t); v += Math.sin(TAU * f * vib * t) * (k === 3 ? 0.3 : 1) + Math.sin(TAU * f * 2 * vib * t) * 0.15; });
        out[i] = v * (0.75 + 0.25 * Math.sin(TAU * 7 * t)) * Math.sin(Math.PI * p) ** 0.7 + (r() * 2 - 1) * 0.04 * Math.sin(Math.PI * p);
      }
      return out;
    }
    case 'ghost-whisper': {
      const out = buf(1.7);
      const f1 = biquad(sr), f2 = biquad(sr);
      for (let i = 0; i < out.length; i++) {
        const t = i / sr, p = t / 1.7;
        if (i % 64 === 0) { const m = Math.sin(t * 5.3) * 0.5 + 0.5; f1.set('bp', 700 + 500 * m, 6); f2.set('bp', 1900 + 900 * (1 - m), 7); }
        const n = r() * 2 - 1;
        out[i] = (f1.run(n) + f2.run(n) * 0.7) * 3 * Math.sin(Math.PI * p) * (0.6 + 0.4 * Math.sin(t * 11) ** 2);
      }
      return out;
    }
    case 'radio-static': {
      const out = buf(0.9);
      const bp = biquad(sr); bp.set('bp', 2200, 0.6);
      for (let i = 0; i < out.length; i++) { const t = i / sr; out[i] = (bp.run(r() * 2 - 1) * 1.5 + (r() < 0.002 ? (r() * 2 - 1) * 3 : 0)) * Math.sin(Math.PI * t / 0.9) ** 0.5 * (0.7 + 0.3 * Math.sin(t * 60)); }
      return out;
    }
    case 'text-pop': case 'type-click': case 'mouse-click': case 'water-drop': {
      const len = kind === 'water-drop' ? 0.32 : kind === 'text-pop' ? 0.09 : 0.06;
      const out = buf(len);
      let ph = 0;
      for (let i = 0; i < out.length; i++) {
        const t = i / sr, p = i / out.length;
        if (kind === 'text-pop') { ph += (TAU * (650 - 330 * p)) / sr; out[i] = Math.sin(ph) * Math.exp(-t * 55) * Math.min(1, t / 0.002); }
        else if (kind === 'water-drop') { ph += (TAU * (500 + 1600 * Math.pow(Math.min(1, t / 0.05), 0.6))) / sr; out[i] = Math.sin(ph) * Math.exp(-t * 16) * Math.min(1, t / 0.003); }
        else {
          const c = (tt: number) => (tt < 0 ? 0 : ((r() * 2 - 1) * 0.5 + Math.sin(TAU * (kind === 'type-click' ? 3600 : 2400) * tt) * 0.5) * Math.exp(-tt * 380));
          out[i] = c(t) + (kind === 'mouse-click' ? c(t - 0.028) * 0.6 : 0);
        }
      }
      return out;
    }
    case 'blip': case 'notification': case 'chime': case 'magic': {
      const len = kind === 'blip' ? 0.16 : kind === 'notification' ? 0.7 : kind === 'chime' ? 1.6 : 1.3;
      const out = buf(len);
      const notes: [number, number][] = kind === 'blip' ? [[880, 0], [1320, 0.06]] : kind === 'notification' ? [[1318.5, 0], [1975.5, 0.12]] : kind === 'chime' ? [[1046.5, 0], [1568, 0.004]] : [[1046.5, 0], [1318.5, 0.07], [1568, 0.14], [2093, 0.21], [2637, 0.28]];
      for (let i = 0; i < out.length; i++) {
        const t = i / sr;
        let v = 0;
        for (const [f, at] of notes) {
          if (t < at) continue;
          const tt = t - at;
          const decay = kind === 'blip' ? 40 : kind === 'chime' ? 2.4 : 5;
          v += (Math.sin(TAU * f * tt) + Math.sin(TAU * f * 2.01 * tt) * 0.3 + Math.sin(TAU * f * 3.98 * tt) * 0.12) * Math.exp(-tt * decay) * Math.min(1, tt / 0.003);
        }
        if (kind === 'magic') v += (r() * 2 - 1) * 0.05 * Math.exp(-t * 3) * (r() < 0.05 ? 4 : 0.3);
        out[i] = v;
      }
      return out;
    }
    case 'camera-flash': {
      const out = buf(0.75);
      let ph = 0;
      for (let i = 0; i < out.length; i++) {
        const t = i / sr;
        const whine = t < 0.3 ? Math.sin((ph += (TAU * (2500 + 6000 * (t / 0.3))) / sr)) * 0.12 * (t / 0.3) : 0;
        const pop = t >= 0.3 ? ((r() * 2 - 1) * Math.exp(-(t - 0.3) * 60) + Math.sin(TAU * 180 * (t - 0.3)) * Math.exp(-(t - 0.3) * 25) * 0.6) : 0;
        out[i] = whine + pop;
      }
      return out;
    }
    case 'film-projector': {
      const out = buf(1.6);
      for (let i = 0; i < out.length; i++) {
        const t = i / sr, ph2 = (t * 24) % 1;
        out[i] = ((r() * 2 - 1) * Math.exp(-ph2 * 40) * 0.8 + Math.sin(TAU * 50 * t) * 0.15 + (r() * 2 - 1) * 0.05) * Math.sin(Math.PI * t / 1.6) ** 0.3;
      }
      return out;
    }
    case 'paper-slide': {
      const out = buf(0.55);
      const lp = biquad(sr);
      for (let i = 0; i < out.length; i++) { const p = i / out.length; if (i % 32 === 0) lp.set('bp', 1500 + 2500 * p, 0.7); out[i] = lp.run(r() * 2 - 1) * 2 * Math.sin(Math.PI * p) ** 1.5; }
      return out;
    }
    case 'swoosh-fast': case 'whoosh':
    default: {
      const len = kind === 'swoosh-fast' ? 0.28 : 0.55;
      const out = buf(len);
      let lp = 0, bp = 0;
      for (let i = 0; i < out.length; i++) {
        const p = i / out.length;
        const env = Math.sin(Math.PI * Math.min(1, p * 1.25)) ** 2;
        const fc = 300 + (kind === 'swoosh-fast' ? 5000 : 3500) * Math.sin(Math.PI * p);
        const a = Math.min(0.99, (TAU * fc) / sr);
        lp += a * ((r() * 2 - 1) - lp); bp += a * (lp - bp);
        out[i] = (lp - bp) * env;
      }
      return out;
    }
  }
}

export interface SfxEvent { time: number; kind: SfxKind | string }

// ─── Ducking envelope (from the transcript's own word timings) ──

/** Music gain per 20 ms of OUTPUT time: dips while words are spoken. */
export function duckEnvelope(words: TranscriptWord[], remap: TimeRemap, strength: number, enabled: boolean): Float32Array {
  const step = 0.02;
  const n = Math.ceil(remap.outDuration / step) + 1;
  const env = new Float32Array(n).fill(1);
  if (!enabled || strength <= 0) return env;
  const speak = new Uint8Array(n);
  if (!words.length) speak.fill(1);
  for (const w of words) {
    const a = Math.max(0, Math.floor((remap.srcToOut(w.start) - 0.1) / step));
    const b = Math.min(n - 1, Math.ceil((remap.srcToOut(w.end) + 0.15) / step));
    for (let i = a; i <= b; i++) speak[i] = 1;
  }
  let g = 1;
  for (let i = 0; i < n; i++) {
    const target = speak[i] ? 1 - strength : 1;
    g += (target - g) * (target < g ? 0.35 : 0.06); // fast attack, slow release
    env[i] = g;
  }
  return env;
}

/** Decode any audio file into a buffer at the given sample rate. */
export async function decodeToRate(blob: Blob, sampleRate: number): Promise<AudioBuffer> {
  const ab = await blob.arrayBuffer();
  const OAC: any = (globalThis as any).OfflineAudioContext || (globalThis as any).webkitOfflineAudioContext;
  const ctx = new OAC(2, 1, sampleRate);
  return await ctx.decodeAudioData(ab);
}

// ─── Mixer ──────────────────────────────────────────────────────

export interface MixerInput {
  voice: AudioBuffer | null;
  sampleRate: number;
  channels: number;
  mix: AudioMixSettings;
  remap: TimeRemap;
  music: AudioBuffer | null;
  duckEnv: Float32Array;
  sfx: SfxEvent[];
}

/**
 * Integrated loudness (LUFS) of planar audio, ITU-R BS.1770-4: K-weighting
 * (high shelf + high pass), 400 ms blocks with 75 % overlap, absolute gate
 * −70 LUFS and relative gate −10 LU. Returns -Infinity for silence.
 */
export function integratedLoudness(chs: Float32Array[], sr: number): number {
  if (!chs.length || !chs[0].length) return -Infinity;
  // K-weighting filter coefficients for this sample rate (libebur128 form;
  // at 48 kHz they equal the coefficients printed in BS.1770)
  const shelf = (() => {
    const fc = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196;
    const K = Math.tan((Math.PI * fc) / sr), Vh = Math.pow(10, G / 20), Vb = Math.pow(Vh, 0.4996667741545416);
    const a0 = 1 + K / Q + K * K;
    return [(Vh + (Vb * K) / Q + K * K) / a0, (2 * (K * K - Vh)) / a0, (Vh - (Vb * K) / Q + K * K) / a0, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0];
  })();
  const hp = (() => {
    const fc = 38.13547087602444, Q = 0.5003270373238773;
    const K = Math.tan((Math.PI * fc) / sr), a0 = 1 + K / Q + K * K;
    return [1, -2, 1, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0];
  })();
  const step = Math.round(sr * 0.1); // 100 ms = a quarter block
  const n = chs[0].length, nStep = Math.floor(n / step);
  if (nStep < 4) return -Infinity;
  const e = new Float64Array(nStep); // K-weighted energy per 100 ms, summed over channels (weight 1 for L/R)
  const [s0, s1, s2, s3, s4] = shelf, [h0, h1, h2, h3, h4] = hp;
  for (let ci = 0; ci < chs.length; ci++) {
    const x = chs[ci];
    // a mono voice played on both channels: measure once, count twice
    if (chs.indexOf(x) < ci) continue;
    const times = chs.filter((c) => c === x).length;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0, z1 = 0, z2 = 0;
    for (let k = 0; k < nStep; k++) {
      let acc = 0;
      for (let i = k * step, end = i + step; i < end; i++) {
        const v = x[i];
        const y = s0 * v + s1 * x1 + s2 * x2 - s3 * y1 - s4 * y2;
        const z = h0 * y + h1 * y1 + h2 * y2 - h3 * z1 - h4 * z2;
        x2 = x1; x1 = v; y2 = y1; y1 = y; z2 = z1; z1 = z;
        acc += z * z;
      }
      e[k] += acc * times;
    }
  }
  // 400 ms blocks (4 steps), 75 % overlap
  const blocks: number[] = [];
  for (let k = 0; k + 4 <= nStep; k++) blocks.push((e[k] + e[k + 1] + e[k + 2] + e[k + 3]) / (4 * step));
  const lufs = (z: number) => -0.691 + 10 * Math.log10(z);
  const abs = blocks.filter((z) => z > 0 && lufs(z) > -70);
  if (!abs.length) return -Infinity;
  const relGate = lufs(abs.reduce((a, b) => a + b, 0) / abs.length) - 10;
  const rel = abs.filter((z) => lufs(z) > relGate);
  return lufs(rel.reduce((a, b) => a + b, 0) / rel.length);
}

/** LUFS target for loudness normalisation (YouTube playback level). */
export const LOUDNESS_TARGET = -14;

const loudnessCache = new WeakMap<object, number>();

export class AudioMixer {
  private voiceCh: Float32Array[] = [];
  private musicCh: Float32Array[] = [];
  private sfxBufs = new Map<string, Float32Array>();
  private sfxOut: { start: number; buf: Float32Array }[] = [];
  private hp: { x: number; y: number }[] = [];
  private keepsS: { outStart: number; srcStart: number; srcStartSec: number; len: number }[];
  /** source/output sample-rate ratio (export may run at 48 kHz for a 44.1 kHz voice) */
  private vRate = 0;
  private vRatio = 1;
  private mRatio = 1;
  readonly totalSamples: number;
  constructor(private inp: MixerInput) {
    const sr = inp.sampleRate;
    if (inp.voice) for (let c = 0; c < inp.channels; c++) this.voiceCh.push(inp.voice.getChannelData(Math.min(c, inp.voice.numberOfChannels - 1)));
    if (inp.music) for (let c = 0; c < inp.channels; c++) this.musicCh.push(inp.music.getChannelData(Math.min(c, inp.music.numberOfChannels - 1)));
    this.vRate = inp.voice?.sampleRate || sr;
    this.vRatio = this.vRate / sr;
    this.mRatio = (inp.music?.sampleRate || sr) / sr;
    this.keepsS = inp.remap.keeps.map((k) => ({ outStart: Math.round(k.outStart * sr), srcStart: Math.round(k.srcStart * sr), srcStartSec: k.srcStart, len: Math.round((k.srcEnd - k.srcStart) * sr) }));
    this.totalSamples = Math.round(inp.remap.outDuration * sr);
    for (const e of inp.sfx) {
      if (!this.sfxBufs.has(e.kind)) this.sfxBufs.set(e.kind, synthSfx(e.kind, sr));
      const lead = SFX_LEAD[e.kind] ?? 0;
      this.sfxOut.push({ start: Math.round((inp.remap.srcToOut(e.time) - lead) * sr), buf: this.sfxBufs.get(e.kind)! });
    }
    this.sfxOut.sort((a, b) => a.start - b.start);
    for (let c = 0; c < inp.channels; c++) this.hp.push({ x: 0, y: 0 });
    if (inp.mix.loudness && inp.voice && this.voiceCh.length) {
      let L = loudnessCache.get(inp.voice);
      if (L === undefined) { L = integratedLoudness(this.voiceCh, this.vRate); loudnessCache.set(inp.voice, L); }
      const vol = inp.mix.voiceVolume ?? 1;
      const voiced = L + 20 * Math.log10(Math.max(1e-6, vol));
      // one fixed gain for the whole mix (voice, music and sounds keep their balance)
      if (Number.isFinite(voiced)) this.normGain = Math.max(0.1, Math.min(8, Math.pow(10, (LOUDNESS_TARGET - voiced) / 20)));
    }
  }
  /** loudness normalisation gain (1 = off) */
  readonly normGain: number = 1;

  /** Planar f32 for output samples [o0, o0+n). */
  render(o0: number, n: number): Float32Array {
    const { channels, mix, sampleRate: sr } = this.inp;
    const out = new Float32Array(n * channels);
    const vol = mix.voiceVolume ?? 1;
    // voice through the remap, with 4 ms fades at each cut
    if (this.voiceCh.length) {
      const fade = Math.floor(sr * 0.004);
      for (const k of this.keepsS) {
        const a = Math.max(o0, k.outStart), b = Math.min(o0 + n, k.outStart + k.len);
        if (b <= a) continue;
        for (let c = 0; c < channels; c++) {
          const src = this.voiceCh[c], base = c * n;
          for (let o = a; o < b; o++) {
            const rel = o - k.outStart;
            let g = vol;
            if (this.keepsS.length > 1) {
              if (rel < fade && k.srcStart > 0) g *= rel / fade;
              else if (k.len - rel < fade) g *= (k.len - rel) / fade;
            }
            let v: number;
            if (this.vRatio === 1) v = src[k.srcStart + rel] || 0;
            else { const pos = (k.srcStartSec * this.vRate) + rel * this.vRatio; const i0 = pos | 0, f = pos - i0; v = (src[i0] || 0) * (1 - f) + (src[i0 + 1] || 0) * f; }
            out[base + (o - o0)] = v * g;
          }
        }
      }
      if (mix.noiseClean) {
        const RC = 1 / (2 * Math.PI * 80), dt = 1 / sr, alpha = RC / (RC + dt);
        for (let c = 0; c < channels; c++) {
          const st = this.hp[c], base = c * n;
          for (let i = 0; i < n; i++) {
            const x = out[base + i];
            const y = alpha * (st.y + x - st.x);
            st.x = x; st.y = y;
            out[base + i] = Math.abs(y) < 0.0016 ? y * 0.3 : y; // gentle gate on room hiss
          }
        }
      }
    }
    // music (looped), ducked
    if (this.musicCh.length && mix.musicVolume > 0) {
      const mlen = this.musicCh[0].length;
      const env = this.inp.duckEnv;
      for (let i = 0; i < n; i++) {
        const o = o0 + i;
        const g = mix.musicVolume * (env[Math.min(env.length - 1, Math.floor(o / sr / 0.02))] ?? 1);
        const m = Math.floor(o * this.mRatio) % mlen;
        for (let c = 0; c < channels; c++) out[c * n + i] += this.musicCh[c][m] * g;
      }
    }
    // sfx
    if (this.sfxOut.length) {
      const sv = mix.sfx.volume ?? 0.6;
      for (const e of this.sfxOut) {
        if (e.start >= o0 + n) break;
        if (e.start + e.buf.length <= o0) continue;
        const a = Math.max(o0, e.start), b = Math.min(o0 + n, e.start + e.buf.length);
        for (let o = a; o < b; o++) {
          const v = e.buf[o - e.start] * sv;
          for (let c = 0; c < channels; c++) out[c * n + (o - o0)] += v;
        }
      }
    }
    if (this.normGain !== 1) for (let i = 0; i < out.length; i++) out[i] *= this.normGain;
    this.limit(out, n, channels, o0);
    return out;
  }

  // Peak limiter on the final mix (replaces a hard clip at ±1). It only acts
  // when voice + music + sounds together go over the ceiling: those samples
  // are turned down and the gain comes back up smoothly (60 ms), instead of
  // the waveform being flattened. Below the ceiling nothing changes.
  private limGain = 1;
  private limNext = 0;
  private limit(out: Float32Array, n: number, channels: number, o0: number) {
    const CEIL = 0.98;
    if (o0 !== this.limNext) this.limGain = 1; // not the next block in order: start fresh
    this.limNext = o0 + n;
    const rel = 1 - Math.exp(-1 / (0.06 * this.inp.sampleRate));
    let g = this.limGain;
    for (let i = 0; i < n; i++) {
      let peak = 0;
      for (let c = 0; c < channels; c++) { const a = Math.abs(out[c * n + i]); if (a > peak) peak = a; }
      const need = peak > CEIL ? CEIL / peak : 1;
      g = Math.min(need, g + (1 - g) * rel);
      if (g < 1) for (let c = 0; c < channels; c++) out[c * n + i] *= g;
    }
    this.limGain = g;
  }
}
