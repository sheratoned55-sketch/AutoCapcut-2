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

function transitionSound(id: string, f: SoundFlavor, n: number): string | null {
  const slide = /slide|push|whip|diag/.test(id);
  const zoom = /zoom/.test(id);
  switch (f) {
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
      // family defaults for the parametric templates
      switch (templateDef(inst.templateId)?.group) {
        case 'Lower Thirds': return [[0, 'swoosh-fast']];
        case 'Titles': return [[0, f === 'documentary' || f === 'storytelling' ? 'swell' : big]];
        case 'Callouts': return [[0, 'pop']];
        case 'Social & CTA': return [[0, 'pop']];
        case 'Data & Info': return [[0, 'swoosh-up'], [1.4, 'ding']];
        case 'Notes & Chats': return [[0, 'paper']];
        case 'Location & Time': return [[0, 'whoosh']];
        default: return [];
      }
    }
  }
}

function keywordSound(f: SoundFlavor): string | null {
  return f === 'viral' || f === 'explainer' ? 'pop' : f === 'trailer' ? 'drum' : f === 'true-crime' ? 'heartbeat' : f === 'documentary' ? 'click' : f === 'dreamy' ? 'sparkle' : null;
}

export function designSounds(args: {
  clips: Clip[];
  transitions: Record<string, ClipTransition>;
  templates: TemplateInstance[];
  keywordTimes: number[];
  flavor: SoundFlavor;
}): SfxEvent[] {
  const { clips, transitions, templates, keywordTimes, flavor } = args;
  const ev: SfxEvent[] = [];
  let n = 0;
  for (let i = 1; i < clips.length; i++) {
    const c = clips[i];
    if (c.media.id === clips[i - 1].media.id) continue;
    const tr = transitions[c.media.id];
    let k: string | null = null;
    if (tr && tr.transId !== 'none') k = transitionSound(tr.transId, flavor, n++);
    else if (flavor === 'viral' || flavor === 'trailer') k = 'swoosh-fast'; // punch the hard cuts
    if (k) ev.push({ time: c.start + (tr ? tr.duration * 0.5 : 0), kind: k });
  }
  for (const t of templates) {
    const spd = Math.max(0.25, t.speed || 1);
    if (t.sfx === 'none') continue;
    const beats: [number, string][] = t.sfx && t.sfx !== 'auto' ? [[0, t.sfx]] : templateBeats(t, flavor);
    for (const [off, kind] of beats) if (off / spd < t.duration) ev.push({ time: t.start + off / spd, kind });
  }
  const kw = keywordSound(flavor);
  if (kw) {
    let last = -99;
    let k = 0;
    for (const t of keywordTimes) {
      if (t - last < 4) continue;
      last = t;
      if (flavor === 'true-crime' && k++ % 3) continue; // heartbeat only now and then
      ev.push({ time: t, kind: kw });
    }
  }
  // de-duplicate: never stack two sounds within 120 ms (keep the earlier/stronger one)
  ev.sort((a, b) => a.time - b.time);
  const out: SfxEvent[] = [];
  for (const e of ev) if (!out.length || e.time - out[out.length - 1].time > 0.12 || e.kind === 'tension-drone') out.push(e);
  return out;
}
