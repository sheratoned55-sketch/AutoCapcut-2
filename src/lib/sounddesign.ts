// Auto sound design: picks a matching (in-app synthesized) sound for every
// transition, template animation beat, keyword pop and hard cut, flavoured by
// the video template style. Event times are in source seconds, exactly where
// the visual happens, so preview and export stay in sync.
import { Clip, ClipTransition, TemplateInstance } from '../types';
import type { SfxEvent } from './audiomix';
import { templateDef } from './templates';

export const SOUND_FLAVORS = [
  { id: 'documentary', name: 'Documentary (subtle)' },
  { id: 'storytelling', name: 'Storytelling (soft swells)' },
  { id: 'trailer', name: 'Trailer (booms & stingers)' },
  { id: 'viral', name: 'Shorts / Viral (pops & swooshes)' },
  { id: 'true-crime', name: 'True Crime (tension)' },
  { id: 'news', name: 'News (beeps & slides)' },
  { id: 'explainer', name: 'Explainer (playful)' },
  { id: 'dreamy', name: 'Dreamy (sparkles)' },
  { id: 'retro', name: 'Retro (glitches & scratches)' },
  // ── v2.4 ──
  { id: 'cinematic', name: 'Cinematic (braams & heavy whooshes)' },
  { id: 'horror', name: 'Horror (whispers, strings, static)' },
  { id: 'hype', name: 'Hype / Sports (slams & sub drops)' },
  { id: 'tech', name: 'Tech / AI (blips & glitches)' },
  { id: 'calm', name: 'Calm (very subtle)' },
  { id: 'kids', name: 'Kids & Fun (pops & sparkles)' },
] as const;
export type SoundFlavor = (typeof SOUND_FLAVORS)[number]['id'];

/** Map a video template style id to its sound flavour. */
export function flavorForPack(pack?: string): SoundFlavor {
  const map: Record<string, SoundFlavor> = {
    trailer: 'trailer', motivational: 'trailer',
    mystery: 'true-crime', 'true-crime': 'true-crime', 'horror-story': 'true-crime', 'netflix-doc': 'true-crime',
    viral: 'viral', 'high-energy': 'viral', podcast: 'viral', sports: 'viral', 'top-list': 'viral',
    news: 'news', corporate: 'news',
    explainer: 'explainer', product: 'explainer', finance: 'explainer',
    dreamy: 'dreamy', memories: 'dreamy', lofi: 'dreamy', 'cinematic-memories': 'dreamy',
    vlog: 'retro', gaming: 'retro',
    storytelling: 'storytelling', travel: 'storytelling', 'video-essay': 'storytelling',
  };
  return (pack && map[pack]) || 'documentary';
}

/** Sound for a plain image change (no transition) in each flavour. */
function cutSound(f: SoundFlavor, n: number): string {
  switch (f) {
    case 'trailer': return n % 3 === 2 ? 'transition-hit' : 'whoosh-heavy';
    case 'cinematic': return n % 4 === 3 ? 'cinematic-hit' : 'whoosh-heavy';
    case 'viral': case 'hype': return n % 4 === 3 ? 'slam' : 'swipe';
    case 'true-crime': return n % 4 === 3 ? 'thud' : 'whoosh-soft';
    case 'horror': return n % 3 === 2 ? 'radio-static' : 'whoosh-soft';
    case 'news': return 'swipe';
    case 'explainer': return n % 2 ? 'swipe' : 'text-pop';
    case 'tech': return n % 3 === 2 ? 'glitch' : 'blip';
    case 'retro': return n % 3 === 2 ? 'tape-stop' : 'swoosh-fast';
    case 'kids': return n % 2 ? 'water-drop' : 'text-pop';
    case 'dreamy': return n % 3 === 2 ? 'sparkle' : 'whoosh-soft';
    case 'calm': return 'whoosh-soft';
    default: return 'whoosh-soft';
  }
}

function transitionSound(id: string, f: SoundFlavor, n: number): string | null {
  // v2.4 transitions have their own natural sound in every flavour
  if (id === 'flash-white' || id === 'flash-black') return f === 'calm' || f === 'dreamy' ? 'whoosh-soft' : f === 'trailer' || f === 'cinematic' ? 'cinematic-hit' : 'camera-flash';
  if (id === 'light-leak') return f === 'trailer' || f === 'cinematic' ? 'reverse-cymbal' : 'swell';
  if (id === 'rgb-split' || id === 'shake-cut') return f === 'horror' ? 'radio-static' : f === 'hype' || f === 'viral' ? 'slam' : 'glitch';
  if (id === 'zoom-through' || id === 'spin-zoom') return f === 'calm' ? 'whoosh-soft' : 'zoom-whoosh';
  if (id === 'drop-in') return f === 'kids' || f === 'explainer' ? 'text-pop' : 'thud';
  if (/reveal|wipe|diamond|blinds|split-open|clock|bars/.test(id)) return f === 'calm' || f === 'documentary' || f === 'storytelling' ? 'whoosh-soft' : f === 'kids' ? 'magic' : f === 'tech' ? 'blip' : 'swipe';
  const slide = /slide|push|whip|diag/.test(id);
  const zoom = /zoom/.test(id);
  switch (f) {
    case 'cinematic': return zoom ? 'zoom-whoosh' : id === 'fade-black' ? 'braam' : 'whoosh-heavy';
    case 'horror': return id === 'fade-black' ? (n % 2 ? 'ghost-whisper' : 'tension-strings') : id === 'glitch' ? 'radio-static' : 'whoosh-soft';
    case 'hype': return zoom ? 'zoom-whoosh' : id === 'zoom-cut' ? 'slam' : 'swipe';
    case 'tech': return id === 'glitch' ? 'glitch' : slide ? 'swipe' : 'blip';
    case 'calm': return id === 'dissolve' ? null : 'whoosh-soft';
    case 'kids': return slide ? 'swipe' : zoom ? 'water-drop' : 'text-pop';
    case 'trailer': return id === 'zoom-cut' ? 'boom' : id === 'fade-black' ? 'impact' : zoom ? 'swoosh-up' : 'whoosh';
    case 'viral': return id === 'zoom-cut' || zoom ? 'swoosh-fast' : slide ? 'whoosh' : 'swoosh-fast';
    case 'true-crime': return id === 'film-burn' ? 'whoosh' : id === 'fade-black' ? (n % 2 ? 'boom' : 'heartbeat') : id === 'glitch' ? 'glitch' : slide || zoom ? 'whoosh' : null;
    case 'news': return slide ? 'swoosh-fast' : zoom ? 'swoosh-up' : 'whoosh';
    case 'explainer': return id === 'zoom-cut' ? 'pop' : slide ? 'swoosh-fast' : zoom ? 'swoosh-up' : null;
    case 'dreamy': return id === 'fade-white' ? 'swell' : id === 'dissolve' ? (n % 3 === 0 ? 'sparkle' : null) : 'wind';
    case 'retro': return id === 'glitch' || slide ? (n % 2 ? 'glitch' : 'record-scratch') : 'swoosh-fast';
    case 'storytelling': return id === 'fade-black' ? 'swell' : slide ? 'whoosh' : zoom ? 'swoosh-up' : id === 'film-burn' ? 'wind' : null;
    default: return slide ? 'whoosh' : zoom ? 'swoosh-up' : id === 'film-burn' ? 'wind' : id === 'glitch' ? 'glitch' : null;
  }
}

/** Sound beats for a template animation: [seconds into the template, sound]. */
function templateBeats(inst: TemplateInstance, f: SoundFlavor): [number, string][] {
  const big = f === 'trailer' ? 'stinger' : f === 'viral' ? 'bass-drop' : f === 'true-crime' ? 'boom' : f === 'dreamy' ? 'sparkle' : 'impact';
  const words = (inst.texts?.text || '').split(/\s+/).filter(Boolean).length;
  switch (inst.templateId) {
    case 'title-card': return [[0, f === 'storytelling' || f === 'documentary' ? 'swell' : big]];
    case 'cinematic-intro': return [[0, 'tension-drone'], [0.5, f === 'dreamy' ? 'sparkle' : 'boom']];
    case 'chapter-card': return [[0, f === 'storytelling' || f === 'documentary' ? 'page-turn' : f === 'trailer' || f === 'true-crime' ? 'boom' : 'impact']];
    case 'label-overlay': return [[0, f === 'documentary' ? 'click' : 'pop']];
    case 'lower-third': return [[0, 'swoosh-fast']];
    case 'timeline': return [[0.3, 'clock-tick']];
    case 'newspaper': return [[0, 'paper'], [0.6, 'shutter']];
    case 'document-zoom': return [[0, 'paper'], [0.8, 'keyboard'], [2.1, 'keyboard'], [0.72 * inst.duration, 'drum']];
    case 'photo-stack': return [[0, 'shutter'], [0.35, 'shutter'], [0.7, 'shutter']];
    case 'split-compare': case 'before-after': return [[0.15, 'whoosh']];
    case 'fact-box': return [[0, 'ding']];
    case 'red-circle': return [[0, 'marker']];
    case 'reveal-card': return [[0, 'swoosh-fast']];
    case 'vs-card': return [[0, 'whoosh'], [0.35, big]];
    case 'outro-card': return [[0, 'sparkle']];
    case 'map-journey': return [[0.1, 'wind']];
    case 'subscribe': return [[1.55, 'click'], [1.85, 'ding']];
    case 'kinetic-text': return Array.from({ length: Math.min(words, 10) }, (_, k) => [k * 0.22, f === 'trailer' ? 'drum' : 'pop'] as [number, string]);
    case 'quote-card': return [[0.2, 'swell']];
    case 'countdown': return [[0, big], [0.2, 'clock-tick']];
    case 'number-counter': return [[0.2, 'swoosh-up'], [2.2, /\$|€|£|₹/.test(inst.texts?.prefix || '') ? 'cash' : 'ding']];
    case 'map-pin': return [[0.55, 'pop'], [0.75, 'whoosh']];
    case 'arrow-callout': return [[0, 'pop'], [0.4, 'swoosh-fast']];
    case 'spotlight': return [[0, 'swoosh-up']];
    case 'triptych': return [[0, 'swoosh-fast'], [0.25, 'swoosh-fast'], [0.5, 'swoosh-fast']];
    case 'breaking-news': return [[0, 'swoosh-fast'], [0.15, 'beep']];
    case 'polaroid-pin': return [[0, 'shutter'], [0.65, 'click']];
    case 'typewriter-title': return [[0, 'keyboard'], ...((inst.texts?.title || '').length > 14 ? [[1.15, 'keyboard'] as [number, string]] : [])];
    case 'glitch-title': return [[0, 'glitch']];
    case 'highlight-text': return [[0.6, 'marker']];
    case 'no-chat': return Array.from({ length: Math.min(5, (inst.texts?.text || '').split('|').filter((x) => x.trim()).length) }, (_, k) => [k * 0.7, 'bubble'] as [number, string]);
    case 'no-handwritten': case 'no-letter': return [[0, 'paper'], [0.4, 'marker']];
    case 'no-redacted': return [[0, 'paper'], [0.8, 'marker']];
    case 'co-cross': case 'co-check': case 'co-marker': return [[0, 'marker']];
    case 'co-magnify': return [[0, 'swoosh-up']];
    case 'da-calendar': return [[0, 'page-turn']];
    case 'da-clock': return [[0, 'clock-tick']];
    case 'so-like': return [[0, 'pop'], [1.2, 'click']];
    case 'so-bell': return [[0, 'ding']];
    case 'pl-coords': case 'pl-time': return [[0, 'beep']];
    case 'ti-neon': return [[0.3, 'glitch']];
    case 'ti-zoom': return [[0, 'swoosh-up'], [0.65, big]];
    default: {
      const pk = /^pk(\d+)-(\w+)$/.exec(inst.templateId);
      if (pk) return packBeats(+pk[1], pk[2], inst);
      const own = EX_HD_BEATS[inst.templateId];
      if (own) return own(inst);
      // family defaults for the parametric templates
      switch (templateDef(inst.templateId)?.group) {
        case 'Lower Thirds': return [[0, 'swoosh-fast']];
        case 'Titles': return [[0, f === 'documentary' || f === 'storytelling' ? 'swell' : big]];
        case 'Callouts': return [[0, 'pop']];
        case 'Social & CTA': return [[0, 'pop']];
        case 'Data & Info': return [[0, 'swoosh-up'], [1.4, 'ding']];
        case 'Notes & Chats': return [[0, 'paper']];
        case 'Location & Time': return [[0, 'whoosh']];
        case 'Photo Templates': return photoBeats(inst.templateId, f);
        default: return [[0, 'text-pop']];
      }
    }
  }
}

/**
 * Documentary packs: each pack's graphics sound like the way they move —
 * a slam for a snap, typing for a typewriter, a projector for film burn,
 * glitches, blips for the HUD scan…
 */
const PACK_SOUND: Record<number, { full: string; small: string; intro: string; extra?: string }> = {
  1: { intro: 'cinematic-hit', full: 'slam', small: 'whoosh-soft' },
  2: { intro: 'whoosh-heavy', full: 'swoosh-fast', small: 'whoosh-soft', extra: 'clock-tick' },
  3: { intro: 'transition-hit', full: 'swoosh-fast', small: 'marker' },
  4: { intro: 'keyboard', full: 'keyboard', small: 'typewriter', extra: 'thud' },
  5: { intro: 'film-projector', full: 'swell', small: 'paper' },
  6: { intro: 'reverse-cymbal', full: 'swell', small: 'whoosh-soft' },
  7: { intro: 'swipe', full: 'swipe', small: 'swipe' },
  8: { intro: 'chime', full: 'whoosh-soft', small: 'whoosh-soft' },
  9: { intro: 'radio-static', full: 'glitch', small: 'glitch' },
  10: { intro: 'beep', full: 'blip', small: 'blip', extra: 'beep' },
  11: { intro: 'keyboard', full: 'typewriter', small: 'typewriter', extra: 'marker' },
};
function packBeats(n: number, kind: string, inst: TemplateInstance): [number, string][] {
  const S = PACK_SOUND[n] || PACK_SOUND[1];
  switch (kind) {
    case 'intro': return [[0, S.intro], ...(n === 1 ? [[0.15, 'sub-drop'] as [number, string]] : []), ...(n === 4 || n === 11 ? [[1.1, 'keyboard'] as [number, string]] : [])];
    case 'chapter': return [[0, n === 5 ? 'film-projector' : n === 9 ? 'radio-static' : S.full], [0.25, n === 4 || n === 11 ? 'typewriter' : 'whoosh-soft']];
    case 'statement': return [[0, S.full], ...(S.extra === 'thud' ? [[0.3, 'thud'] as [number, string]] : [])];
    case 'stat': return [[0, n === 2 || n === 10 ? 'clock-tick' : 'swoosh-up'], [1.2, n === 4 || n === 9 ? 'thud' : 'ding']];
    case 'date': return [[0, S.small], [0.5, n === 11 || n === 4 ? 'typewriter' : 'whoosh-soft']];
    case 'quote': return [[0.1, n === 4 || n === 11 ? 'keyboard' : 'swell']];
    case 'outro': return [[0, 'reverse-cymbal'], [0.5, 'paper-slide']];
    default: return [[0, S.small], ...(n === 11 ? [[0.1, 'marker'] as [number, string]] : [])];
  }
}
const EX_HD_BEATS: Record<string, (inst: TemplateInstance) => [number, string][]> = {
  'ex-keyword': () => [[0, 'slam']],
  'ex-stat': () => [[0, 'swoosh-up'], [1.2, 'thud']],
  'ex-target': () => [[0, 'blip'], [0.55, 'beep']],
  'ex-radar': () => [[0, 'blip'], [0.55, 'blip'], [1.1, 'blip']],
  'ex-loupe': () => [[0, 'swoosh-up']],
  'ex-danger': () => [[0, 'riser-short']],
  'ex-heartbeat': () => [[0.2, 'heartbeat']],
  'ex-blueprint': () => [[0, 'beep'], [0.3, 'blip']],
  'ex-ping': () => [[0.35, 'pop'], [0.5, 'blip']],
  'ex-strip-reveal': () => [[0, 'whoosh'], [0.25, 'whoosh-soft'], [0.7, 'cinematic-hit']],
  'ex-triple-split': () => [[0.35, 'drum'], [0.6, 'drum'], [0.85, 'drum']],
  'ex-handdrawn': () => [[0, 'marker']],
  'ex-selection': () => [[0, 'click'], [0.5, 'blip']],
  'ex-photo-card': () => [[0, 'paper-slide']],
  'ex-compare': () => [[0, 'whoosh'], [0.5, 'slam']],
  'ex-dimension': () => [[0, 'swoosh-fast']],
  'ex-elevation': () => [[0, 'riser']],
  'ex-altitude': () => [[0, 'clock-tick']],
  'ex-globe': () => [[0, 'zoom-whoosh'], [1.2, 'blip']],
  'ex-era': () => [[0, 'clock-tick']],
  'ex-progress': () => [[0, 'swoosh-up'], [1.4, 'ding']],
  'hd-desk-photo': () => [[0, 'paper-slide']],
  'hd-desk-collage': () => [[0, 'paper-slide'], [0.25, 'paper-slide'], [0.5, 'paper-slide'], [0.9, 'paper']],
  'hd-clipping': () => [[0, 'paper'], [0.6, 'marker'], [1.2, 'thud']],
  'hd-map-route': () => [[0.2, 'marker'], [0.6, 'page-turn'], [1.8, 'marker']],
  'hd-markup': () => [[0, 'marker'], [0.7, 'typewriter']],
  'hd-typed-caption': () => [[0.1, 'keyboard']],
  'hd-glitch-statement': (inst) => { const at = Math.max(0.9, parseFloat(inst.texts?.at || '1.1') || 1.1); return [[0, 'thud'], [at, 'glitch'], [at + 0.02, 'sub-drop']]; },
  'hd-checklist': () => [[0.65, 'marker'], [1.1, 'marker'], [1.55, 'marker'], [2.0, 'marker']],
  'hd-sticky': () => [[0, 'paper']],
};

/** Sounds for the photo templates (cards landing, flashes, typing…). */
function photoBeats(id: string, f: SoundFlavor): [number, string][] {
  const land = f === 'kids' ? 'text-pop' : 'paper-slide';
  switch (id) {
    case 'ph-polaroid-trio': case 'ph-stack-cards': case 'ph-scrapbook': case 'ph-evidence-board': return [[0, 'camera-flash'], [0.25, land], [0.5, land]];
    case 'ph-collage-3': case 'ph-collage-4': case 'ph-mosaic': case 'ph-split-3-vertical': return [[0, 'swipe'], [0.15, 'text-pop'], [0.3, 'text-pop'], [0.45, 'text-pop']];
    case 'ph-phone': return [[0, 'swipe'], [0.8, 'notification']];
    case 'ph-laptop': return [[0, 'mouse-click']];
    case 'ph-tv': return [[0, 'radio-static']];
    case 'ph-cinema': return [[0, 'film-projector']];
    case 'ph-filmstrip': return [[0, 'film-projector']];
    case 'ph-case-file': return [[0, 'paper-slide'], [0.6, 'keyboard'], [2.4, 'slam']];
    case 'ph-wanted': case 'ph-newspaper-photo': return [[0, 'paper'], [0.35, f === 'trailer' || f === 'cinematic' ? 'cinematic-hit' : 'thud']];
    case 'ph-instant-develop': return [[0, 'camera-flash']];
    case 'ph-social-post': return [[0, 'swipe'], [1.0, 'text-pop']];
    case 'ph-split-diagonal': return [[0, 'swipe'], [0.5, f === 'hype' || f === 'viral' ? 'slam' : 'transition-hit']];
    case 'ph-before-after-slider': return [[0.2, 'whoosh-soft']];
    case 'ph-iris-reveal': case 'ph-hero-title': return [[0, f === 'calm' || f === 'documentary' ? 'swell' : 'braam']];
    case 'ph-zoom-detail': return [[0.3, 'zoom-whoosh']];
    case 'ph-timeline-photos': return [[0, 'whoosh-soft'], [0.35, 'text-pop'], [0.7, 'text-pop'], [1.05, 'text-pop']];
    default: return [[0, 'whoosh-soft']];
  }
}

/** Short sound when the template's own words appear (keywords / numbers get a soft pop). */
function textBeats(inst: TemplateInstance, f: SoundFlavor): [number, string][] {
  const text = Object.values(inst.texts || {}).join(' ');
  const keys = (text.match(/\b(\d[\d,.%$]*|[A-Z][A-Z]{2,}|[A-Z][a-z]{3,})\b/g) || []).slice(0, 3);
  const k = f === 'calm' || f === 'documentary' ? 'type-click' : f === 'tech' ? 'blip' : f === 'horror' ? 'type-click' : 'text-pop';
  return keys.map((_, i) => [0.45 + i * 0.22, k] as [number, string]);
}

function keywordSound(f: SoundFlavor): string | null {
  return f === 'viral' || f === 'explainer' ? 'pop' : f === 'trailer' ? 'drum' : f === 'true-crime' ? 'heartbeat' : f === 'documentary' ? 'click' : f === 'dreamy' ? 'sparkle'
    : f === 'cinematic' ? 'thud' : f === 'hype' ? 'slam' : f === 'tech' ? 'blip' : f === 'kids' ? 'text-pop' : f === 'horror' ? 'ghost-whisper' : f === 'calm' ? 'type-click' : f === 'storytelling' ? 'text-pop' : f === 'news' ? 'blip' : null;
}

export function designSounds(args: {
  clips: Clip[];
  transitions: Record<string, ClipTransition>;
  templates: TemplateInstance[];
  keywordTimes: number[];
  flavor: SoundFlavor;
  /** a sound on every image change, also plain cuts (default true) */
  everyCut?: boolean;
  /** caption keyword pops: off / some (≥4 s) / many (≥1.5 s) */
  keywordDensity?: 'off' | 'some' | 'many';
  /** pops when template keywords/numbers appear (default true) */
  templateText?: boolean;
}): SfxEvent[] {
  const { clips, transitions, templates, keywordTimes, flavor } = args;
  const everyCut = args.everyCut !== false, density = args.keywordDensity || 'some', tText = args.templateText !== false;
  const ev: SfxEvent[] = [];
  let n = 0;
  for (let i = 1; i < clips.length; i++) {
    const c = clips[i];
    if (c.media.id === clips[i - 1].media.id) continue;
    const tr = transitions[c.media.id];
    let k: string | null = null;
    if (tr && tr.transId !== 'none') k = transitionSound(tr.transId, flavor, n);
    else if (flavor === 'viral' || flavor === 'trailer') k = 'swoosh-fast'; // punch the hard cuts
    if (!k && everyCut) k = cutSound(flavor, n);
    n++;
    if (k) ev.push({ time: c.start + (tr && tr.transId !== 'none' ? tr.duration * 0.5 : 0), kind: k });
  }
  for (const t of templates) {
    const spd = Math.max(0.25, t.speed || 1);
    if (t.sfx === 'none') continue;
    const beats: [number, string][] = t.sfx && t.sfx !== 'auto' ? [[0, t.sfx]] : templateBeats(t, flavor);
    if (tText && (!t.sfx || t.sfx === 'auto') && !['kinetic-text', 'typewriter-title', 'no-chat', 'document-zoom', 'ph-case-file'].includes(t.templateId)) beats.push(...textBeats(t, flavor));
    for (const [off, kind] of beats) if (off / spd < t.duration) ev.push({ time: t.start + off / spd, kind });
  }
  const kw = density === 'off' ? null : keywordSound(flavor);
  if (kw) {
    const gap = density === 'many' ? 1.5 : 4;
    let last = -99;
    let k = 0;
    for (const t of keywordTimes) {
      if (t - last < gap) continue;
      last = t;
      if ((flavor === 'true-crime' || flavor === 'horror') && k++ % 3) continue; // heartbeat / whisper only now and then
      ev.push({ time: t, kind: kw });
    }
  }
  // de-duplicate: never stack two sounds within 120 ms (keep the earlier/stronger one)
  ev.sort((a, b) => a.time - b.time);
  const out: SfxEvent[] = [];
  for (const e of ev) if (!out.length || e.time - out[out.length - 1].time > 0.12 || e.kind === 'tension-drone') out.push(e);
  return out;
}
