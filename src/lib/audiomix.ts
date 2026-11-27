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
  { id: 'whoosh', name: 'Whoosh' },
  { id: 'swoosh-fast', name: 'Fast Swoosh' },
  { id: 'reveal', name: 'Shimmer Reveal' },
  { id: 'click', name: 'Click' },
  { id: 'impact', name: 'Cinematic Impact' },
  { id: 'boom', name: 'Deep Boom' },
  { id: 'riser', name: 'Tension Riser' },
  { id: 'shutter', name: 'Camera Shutter' },
  { id: 'typewriter', name: 'Typewriter Key' },
  { id: 'heartbeat', name: 'Heartbeat' },
  { id: 'glitch', name: 'Glitch' },
  { id: 'ding', name: 'Ding' },
  { id: 'paper', name: 'Paper Rustle' },
  { id: 'drum', name: 'Drum Hit' },
] as const;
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
  if (peak > 0) for (let i = 0; i < out.length; i++) out[i] *= 0.8 / peak;
  sfxCache.set(key, out);
  return out;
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
      const lead = e.kind === 'whoosh' || e.kind === 'swoosh-fast' ? 0.18 : e.kind === 'riser' ? 2.3 : 0;
      this.sfxOut.push({ start: Math.round((inp.remap.srcToOut(e.time) - lead) * sr), buf: this.sfxBufs.get(e.kind)! });
    }
    this.sfxOut.sort((a, b) => a.start - b.start);
    for (let c = 0; c < inp.channels; c++) this.hp.push({ x: 0, y: 0 });
  }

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
    for (let i = 0; i < out.length; i++) { const s = out[i]; out[i] = s > 1 ? 1 : s < -1 ? -1 : s; }
    return out;
  }
}
