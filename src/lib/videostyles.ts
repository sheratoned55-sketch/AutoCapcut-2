// Video template styles = animation packs. Each one decides HOW the video
// moves and is structured: camera-motion engine, transitions, punch-ins,
// caption style, a matching documentary look, and story templates placed
// automatically (intro, chapter cards, labels, fact boxes, timeline, outro).
// Never touches segments, timings or media.
import { MotionStyleId, Project, TemplateInstance } from '../types';
import { DEFAULT_AUTO_ANIM } from './fx';
import { DEFAULT_AUDIO_MIX } from './audiomix';
import { flavorForPack } from './sounddesign';
import { applyDocStyle } from './docstyles';
import { newTemplateInstance, templateDef } from './templates';
import { extractKeywords } from './text';

export interface VideoStyle {
  id: string;
  name: string;
  group?: 'Documentary' | 'Story' | 'YouTube' | 'Social' | 'Business' | 'Lifestyle';
  desc: string;
  motion: MotionStyleId;
  amount: number;
  transitions: string[];
  transitionDuration: number;
  punchIn: boolean;
  caption: string;
  look: string;
  intro?: 'title-card' | 'cinematic-intro' | 'hook' | 'photo-stack' | 'kinetic' | 'typewriter' | 'glitch';
  chapters?: number;
  labels?: number;
  facts?: number;
  timeline?: boolean;
  newspaper?: boolean;
  documentZoom?: boolean;
  outro?: boolean;
  subscribe?: boolean;
  counter?: boolean;
  breaking?: boolean;
  polaroid?: boolean;
  spotlight?: boolean;
  mapPin?: boolean;
  quote?: boolean;
  kinetic?: boolean;
  /** extra templates spread over the video, texts auto-filled from the script */
  inserts?: string[];
  /** Top-N list: countdown cards #N … #1 */
  countdown?: number;
}

export const VIDEO_STYLES: VideoStyle[] = [
  { id: 'documentary', group: 'Documentary', name: 'Documentary', desc: 'Calm Ken Burns, dissolves, title + location labels', motion: 'documentary', amount: 0.09, transitions: ['dissolve'], transitionDuration: 0.6, punchIn: false, caption: 'doc-serif', look: 'history-channel', intro: 'title-card', labels: 4, mapPin: true, outro: true },
  { id: 'storytelling', group: 'Story', name: 'Storytelling', desc: 'Soft reveals, slow push, chapter cards that tell the story', motion: 'storytelling', amount: 0.1, transitions: ['dissolve', 'fade-black'], transitionDuration: 0.8, punchIn: false, caption: 'karaoke', look: 'nat-geo', intro: 'typewriter', chapters: 4, quote: true, outro: true },
  { id: 'trailer', group: 'Story', name: 'Cinematic Trailer', desc: 'Building push-ins, zoom cuts & black fades', motion: 'trailer', amount: 0.1, transitions: ['zoom-cut', 'fade-black', 'zoom-blur'], transitionDuration: 0.35, punchIn: true, caption: 'big-hook', look: 'cinematic-epic', intro: 'cinematic-intro', kinetic: true, outro: true },
  { id: 'viral', group: 'Social', name: 'Shorts / Viral', desc: 'Zoom-pop on every cut, hook title, bold captions', motion: 'viral', amount: 0.12, transitions: ['zoom-cut', 'whip-left', 'zoom-in'], transitionDuration: 0.25, punchIn: true, caption: 'hormozi', look: 'youtube-explainer', intro: 'kinetic', subscribe: true, counter: true },
  { id: 'true-crime', group: 'Documentary', name: 'True Crime Investigation', desc: 'Handheld sway, film burns, case-file inserts', motion: 'handheld', amount: 0.1, transitions: ['film-burn', 'fade-black'], transitionDuration: 0.5, punchIn: true, caption: 'karaoke', look: 'true-crime', intro: 'title-card', labels: 3, documentZoom: true, polaroid: true, spotlight: true, outro: true },
  { id: 'news', group: 'Documentary', name: 'News Report', desc: 'Slide-in shots, location labels, ticker captions', motion: 'news', amount: 0.08, transitions: ['slide-left', 'push-up'], transitionDuration: 0.35, punchIn: false, caption: 'ticker', look: 'modern-clean', labels: 4, newspaper: true, breaking: true },
  { id: 'explainer', group: 'YouTube', name: 'Explainer', desc: 'Bouncy pop-ins, fact boxes, quick cuts', motion: 'explainer', amount: 0.08, transitions: ['zoom-cut', 'slide-left'], transitionDuration: 0.3, punchIn: true, caption: 'word-pop', look: 'youtube-explainer', intro: 'hook', facts: 2, counter: true, subscribe: true, outro: true },
  { id: 'history', group: 'Documentary', name: 'History Lesson', desc: 'Archive look, timeline of the years, newspaper headline', motion: 'documentary', amount: 0.07, transitions: ['dissolve'], transitionDuration: 0.7, punchIn: false, caption: 'doc-serif', look: 'national-archive', intro: 'title-card', timeline: true, newspaper: true, labels: 3, mapPin: true, quote: true, outro: true },
  { id: 'mystery', group: 'Story', name: 'Mystery / Suspense', desc: 'Slow cinematic roll, black fades, chapters', motion: 'cinematic', amount: 0.1, transitions: ['fade-black', 'film-burn'], transitionDuration: 0.7, punchIn: true, caption: 'glitch', look: 'horror', intro: 'glitch', chapters: 3, spotlight: true, outro: true },
  { id: 'memories', group: 'Lifestyle', name: 'Memories Slideshow', desc: 'Smooth pans, long dissolves, photo-stack intro', motion: 'slideshow', amount: 0.1, transitions: ['dissolve'], transitionDuration: 1.0, punchIn: false, caption: 'minimal', look: 'old-photo-album', intro: 'photo-stack', polaroid: true },
  { id: 'dreamy', group: 'Story', name: 'Dreamy Story', desc: 'Floating motion, glow, slow fades', motion: 'dreamy', amount: 0.1, transitions: ['dissolve', 'fade-white'], transitionDuration: 1.0, punchIn: false, caption: 'fade-line', look: 'dreamy-ai', intro: 'cinematic-intro', chapters: 3, quote: true },
  { id: 'vlog', group: 'Lifestyle', name: 'Handheld Vlog', desc: 'Camera sway, quick slides, playful captions', motion: 'handheld', amount: 0.08, transitions: ['slide-left', 'whip-left'], transitionDuration: 0.3, punchIn: true, caption: 'bounce', look: 'camcorder', subscribe: true },
  // ── v2.3: 18 more styles ──
  { id: 'netflix-doc', group: 'Documentary', name: 'Streaming Docuseries', desc: 'Moody grade, black fades, serif lower thirds, big dates', motion: 'cinematic', amount: 0.08, transitions: ['fade-black', 'dissolve'], transitionDuration: 0.7, punchIn: false, caption: 'doc-serif', look: 'true-crime', intro: 'title-card', chapters: 3, inserts: ['lt-doc', 'pl-date', 'lt-doc'], outro: true },
  { id: 'video-essay', group: 'YouTube', name: 'Video Essay', desc: 'Calm pacing, marker highlights, quotes & minimal titles', motion: 'storytelling', amount: 0.07, transitions: ['dissolve', 'slide-left'], transitionDuration: 0.5, punchIn: false, caption: 'minimal', look: 'modern-clean', inserts: ['ti-serif', 'highlight-text', 'lt-minimal', 'co-marker', 'quote-card'] },
  { id: 'high-energy', group: 'YouTube', name: 'High-Energy Challenge', desc: 'Huge zoom pops, day counter, like & subscribe hits', motion: 'viral', amount: 0.15, transitions: ['zoom-cut', 'whip-left', 'zoom-blur'], transitionDuration: 0.22, punchIn: true, caption: 'hormozi', look: 'youtube-explainer', intro: 'kinetic', inserts: ['pl-day', 'ti-zoom', 'co-pulse', 'so-like'], subscribe: true },
  { id: 'lofi', group: 'Lifestyle', name: 'Lo-fi Chill', desc: 'Slow floaty motion, sticky notes, soft fades', motion: 'dreamy', amount: 0.06, transitions: ['dissolve'], transitionDuration: 1.2, punchIn: false, caption: 'fade-line', look: 'super8', inserts: ['no-sticky', 'pl-weather', 'no-handwritten'] },
  { id: 'travel', group: 'Lifestyle', name: 'Travel Film', desc: 'Smooth pans, location bars, GPS coordinates, map pin', motion: 'slideshow', amount: 0.12, transitions: ['slide-left', 'whip-left', 'dissolve'], transitionDuration: 0.45, punchIn: false, caption: 'bounce', look: 'nat-geo', intro: 'typewriter', mapPin: true, inserts: ['pl-bar', 'pl-coords', 'pl-bar', 'pl-weather'] },
  { id: 'corporate', group: 'Business', name: 'Corporate Promo', desc: 'Clean boxed titles, glass lower thirds, check marks', motion: 'news', amount: 0.06, transitions: ['push-up', 'slide-left'], transitionDuration: 0.4, punchIn: false, caption: 'pill', look: 'modern-clean', inserts: ['ti-boxed', 'lt-glass', 'co-check', 'lt-glass'], outro: true },
  { id: 'cinematic-memories', group: 'Lifestyle', name: 'Cinematic Memories', desc: 'Soft glow, white flashes, elegant serif titles', motion: 'storytelling', amount: 0.08, transitions: ['dissolve', 'fade-white'], transitionDuration: 1.0, punchIn: false, caption: 'letterbox', look: 'dreamy-ai', inserts: ['ti-serif', 'quote-card', 'no-letter'] },
  { id: 'gaming', group: 'Social', name: 'Gaming Montage', desc: 'Glitch hits, neon titles, fast zoom cuts', motion: 'viral', amount: 0.14, transitions: ['glitch', 'zoom-cut', 'whip-left'], transitionDuration: 0.25, punchIn: true, caption: 'glitch', look: 'cinematic-epic', intro: 'glitch', inserts: ['ti-neon', 'co-question', 'so-follow'] },
  { id: 'podcast', group: 'Social', name: 'Podcast Clips', desc: 'Steady frame, speaker tags, social post & comment prompt', motion: 'handheld', amount: 0.04, transitions: ['zoom-cut'], transitionDuration: 0.2, punchIn: true, caption: 'karaoke', look: 'modern-clean', inserts: ['lt-pill', 'no-post', 'so-comment'] },
  { id: 'motivational', group: 'YouTube', name: 'Motivational', desc: 'Trailer push-ins, stacked titles, big quote moments', motion: 'trailer', amount: 0.1, transitions: ['fade-black', 'zoom-cut'], transitionDuration: 0.5, punchIn: true, caption: 'big-hook', look: 'cinematic-epic', intro: 'kinetic', inserts: ['ti-stacked', 'quote-card', 'ti-bold'] },
  { id: 'sports', group: 'Social', name: 'Sports Highlights', desc: 'Whip pans, big numbers, time stamps', motion: 'viral', amount: 0.13, transitions: ['whip-left', 'zoom-blur', 'slide-left'], transitionDuration: 0.25, punchIn: true, caption: 'thick-outline', look: 'youtube-explainer', inserts: ['ti-bignum', 'pl-time', 'co-pulse'] },
  { id: 'real-estate', group: 'Business', name: 'Property Tour', desc: 'Gentle pans, feature tags, location bar', motion: 'slideshow', amount: 0.08, transitions: ['slide-left', 'dissolve'], transitionDuration: 0.5, punchIn: false, caption: 'pill', look: 'modern-clean', inserts: ['lt-bar', 'co-tag', 'pl-bar', 'co-tag'], outro: true },
  { id: 'product', group: 'Business', name: 'Product Showcase', desc: 'Pop-ins, magnifier details, link CTA', motion: 'explainer', amount: 0.08, transitions: ['zoom-in', 'slide-left'], transitionDuration: 0.35, punchIn: true, caption: 'word-pop', look: 'modern-clean', inserts: ['co-magnify', 'co-pulse', 'so-rating', 'so-link'] },
  { id: 'horror-story', group: 'Story', name: 'Horror Story', desc: 'Shaky camera, creepy chat logs, redacted files', motion: 'handheld', amount: 0.12, transitions: ['glitch', 'fade-black'], transitionDuration: 0.45, punchIn: true, caption: 'glitch', look: 'horror', intro: 'typewriter', inserts: ['no-chat', 'no-redacted', 'co-question'], outro: true },
  { id: 'science', group: 'YouTube', name: 'Science Explained', desc: 'Clean motion, tech lower thirds, brackets & facts', motion: 'cinematic', amount: 0.07, transitions: ['dissolve', 'zoom-in'], transitionDuration: 0.5, punchIn: false, caption: 'minimal', look: 'nat-geo', facts: 2, inserts: ['ti-spaced', 'lt-tech', 'co-bracket'] },
  { id: 'finance', group: 'Business', name: 'Money & Finance', desc: 'Number counters, two-tone lower thirds, highlight boxes', motion: 'explainer', amount: 0.08, transitions: ['zoom-cut', 'slide-left'], transitionDuration: 0.3, punchIn: true, caption: 'keyword', look: 'modern-clean', counter: true, inserts: ['lt-split', 'co-box', 'ti-bignum'] },
  { id: 'biography', group: 'Documentary', name: 'Biography', desc: 'Old photos, letters, gold lower thirds, dates', motion: 'documentary', amount: 0.08, transitions: ['dissolve'], transitionDuration: 0.8, punchIn: false, caption: 'doc-serif', look: 'old-photo-album', intro: 'title-card', timeline: true, polaroid: true, inserts: ['lt-gold', 'no-letter', 'pl-date'], outro: true },
  { id: 'top-list', group: 'YouTube', name: 'Top 5 Countdown', desc: 'Numbered countdown cards #5 → #1, bold captions', motion: 'viral', amount: 0.1, transitions: ['zoom-cut', 'fade-black'], transitionDuration: 0.3, punchIn: true, caption: 'big-hook', look: 'youtube-explainer', intro: 'kinetic', countdown: 5, subscribe: true, outro: true },

];

export const videoStyle = (id?: string) => VIDEO_STYLES.find((v) => v.id === id);

/** Story templates for a pack, placed on the project's own segments (never overlapping each other or your templates). */
export function buildAutoTemplates(v: VideoStyle, project: Project): TemplateInstance[] {
  const total = project.audioDuration || project.clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0);
  if (total < 4) return [];
  const segs = project.segments.filter((s) => s.endTime > s.startTime);
  const taken: [number, number][] = (project.templateInstances || []).filter((t) => !t.auto).map((t) => [t.start, t.start + t.duration]);
  const out: TemplateInstance[] = [];
  const free = (a: number, b: number) => b <= total && taken.every(([x, y]) => b <= x || a >= y);
  const add = (id: string, start: number, dur: number, texts: Record<string, string>) => {
    const d = Math.min(dur, total - start);
    if (d < 1.2 || !free(start, start + d)) return false;
    const inst = newTemplateInstance(id, start);
    inst.duration = d; inst.auto = true;
    inst.texts = { ...inst.texts, ...texts };
    out.push(inst); taken.push([start, start + d]);
    return true;
  };
  const title = project.name.toUpperCase();
  const firstLine = (() => {
    const w = (project.transcript || []).slice(0, 30).map((x) => x.word.trim()).join(' ') || segs[0]?.text || project.name;
    const stop = w.search(/[.!?]/);
    return (stop > 10 ? w.slice(0, stop + 1) : w).split(/\s+/).slice(0, 9).join(' ');
  })();
  const yearOf = (t: string) => (t.match(/\b(1[5-9]\d\d|20\d\d)\b/) || [])[0];

  if (v.intro === 'title-card') add('title-card', 0, 4, { title, sub: firstLine });
  if (v.intro === 'cinematic-intro') add('cinematic-intro', 0, 4.5, { title: title.split('').join(' ').slice(0, 40), sub: 'A STORY IN ' + Math.max(1, v.chapters || 1) + ' PARTS' });
  if (v.intro === 'hook') add('title-card', 0, 2.8, { title: firstLine.toUpperCase(), sub: '' });
  if (v.intro === 'photo-stack') add('photo-stack', 0, 4.5, { caption: project.name });
  if (v.intro === 'kinetic') add('kinetic-text', 0, 3.2, { text: firstLine.toUpperCase() });
  if (v.intro === 'typewriter') add('typewriter-title', 0, 4.5, { title: project.name, sub: yearOf(segs.map((x) => x.text).join(' ')) || firstLine.split(/\s+/).slice(0, 5).join(' ') });
  if (v.intro === 'glitch') add('glitch-title', 0, 3.5, { title: title.slice(0, 22), sub: firstLine.split(/\s+/).slice(0, 6).join(' ') });
  const at = (frac: number) => segs[Math.min(segs.length - 1, Math.max(1, Math.floor(segs.length * frac)))];

  if (v.chapters && segs.length > 3) {
    const n = Math.min(v.chapters, Math.floor(segs.length / 2));
    for (let k = 1; k <= n; k++) {
      const s = segs[Math.min(segs.length - 1, Math.round((k * segs.length) / (n + 1)))];
      const kw = extractKeywords(s.text, 2).map((w) => w[0].toUpperCase() + w.slice(1)).join(' & ') || `Part ${k + 1}`;
      add('chapter-card', s.startTime, 3, { num: `CHAPTER ${k + 1}`, title: kw });
    }
  }
  if (v.labels) {
    let n = 0;
    for (const s of segs) {
      if (n >= v.labels) break;
      const kw = extractKeywords(s.text, 3);
      const proper = kw.find((w) => /^\p{Lu}/u.test(w) && !/^\d+$/.test(w));
      const yr = yearOf(s.text);
      if (!proper && !yr) continue;
      if (add('label-overlay', s.startTime + 0.3, Math.min(4, s.endTime - s.startTime - 0.3), { label: (proper || yr || '').toUpperCase(), sub: proper && yr ? yr : '' })) n++;
    }
  }
  if (v.facts) {
    let n = 0;
    for (const s of segs) {
      if (n >= v.facts) break;
      if (!/\d/.test(s.text)) continue;
      const fact = s.text.length > 90 ? s.text.slice(0, 87).trim() + '…' : s.text;
      if (add('fact-box', s.startTime + 0.4, Math.min(5, s.endTime - s.startTime - 0.4), { head: 'DID YOU KNOW?', fact })) n++;
    }
  }
  if (v.timeline) {
    const years = [...new Set(segs.map((s) => yearOf(s.text)).filter(Boolean) as string[])].sort().slice(0, 5);
    if (years.length >= 2) {
      const s = segs.find((x) => yearOf(x.text) === years[years.length - 1])!;
      add('timeline', s.startTime, 5, { title: title.slice(0, 30), years: years.join(', '), active: String(years.length) });
    }
  }
  if (v.newspaper && segs.length > 2) {
    const s = segs[Math.floor(segs.length / 3)];
    add('newspaper', s.startTime, 4.5, { headline: s.text.split(/\s+/).slice(0, 7).join(' ').toUpperCase(), paper: 'THE DAILY CHRONICLE', date: yearOf(project.segments.map((x) => x.text).join(' ')) || 'Special Edition' });
  }
  if (v.documentZoom) {
    const s = segs.find((x) => /police|evidence|report|letter|document|file|case|court|record/i.test(x.text)) || segs[Math.floor(segs.length / 2)];
    if (s) add('document-zoom', s.startTime, 5, { head: 'CASE FILE', body: s.text, stamp: 'CONFIDENTIAL' });
  }
  const kwOf = (t: string) => extractKeywords(t, 3);
  if (v.mapPin) {
    const s = segs.find((x) => kwOf(x.text).some((w) => /^\p{Lu}/u.test(w)) && x.index > 1);
    if (s) { const place = kwOf(s.text).find((w) => /^\p{Lu}/u.test(w))!; add('map-pin', s.startTime + 0.2, 4, { label: place.toUpperCase(), sub: yearOf(s.text) || '', x: '0.56', y: '0.46' }); }
  }
  if (v.counter) {
    const s = segs.find((x) => /\b\d[\d,.]*\b/.test(x.text) && !yearOf(x.text)) || segs.find((x) => /\b\d{2,}\b/.test(x.text));
    if (s) {
      const num = (s.text.match(/\d[\d,.]*/) || ['0'])[0].replace(/[,]/g, '');
      const money = /\$|dollar|money|million|billion|paid|stole/i.test(s.text);
      add('number-counter', s.startTime + 0.2, 4.5, { value: num, prefix: money ? '$' : '', suffix: '', label: kwOf(s.text).filter((w) => !/\d/.test(w)).join(' ').toLowerCase() || 'and counting' });
    }
  }
  if (v.breaking && segs.length > 3) { const s = at(0.6); add('breaking-news', s.startTime, 6, { headline: s.text.split(/\s+/).slice(0, 8).join(' '), ticker: segs.slice(0, 4).map((x) => x.text.split(/\s+/).slice(0, 6).join(' ')).join(' · ') }); }
  if (v.polaroid && segs.length > 3) { const s = at(0.45); add('polaroid-pin', s.startTime + 0.2, 4.5, { caption: kwOf(s.text).join(' · ') + (yearOf(s.text) ? ` · ${yearOf(s.text)}` : '') }); }
  if (v.spotlight && segs.length > 3) { const s = at(0.7); add('spotlight', s.startTime + 0.3, 4, { label: (kwOf(s.text)[0] || 'Look closer') + '…', x: '0.5', y: '0.45' }); }
  if (v.quote && segs.length > 3) { const s = segs.reduce((best, x) => (x.text.length > best.text.length && x.text.length < 140 ? x : best), segs[1]); add('quote-card', s.startTime, 5.5, { quote: s.text, who: '— ' + project.name }); }
  if (v.kinetic && segs.length > 3) { const s = at(0.8); add('kinetic-text', s.startTime, 3.2, { text: s.text.split(/\s+/).slice(0, 6).join(' ').toUpperCase() }); }
  if (v.subscribe && total > 30) add('subscribe', Math.min(total * 0.35, 90), 4, {});
  if (v.countdown && segs.length > 3) {
    const n = Math.min(v.countdown, segs.length - 1);
    for (let k = 0; k < n; k++) {
      const sg = segs[Math.min(segs.length - 1, 1 + Math.floor((k * (segs.length - 1)) / n))];
      add('countdown', sg.startTime, 3, { number: `#${n - k}`, title: (kwOf(sg.text).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ') || `Number ${n - k}`) });
    }
  }
  if (v.inserts?.length && segs.length > 2) {
    const n = v.inserts.length;
    v.inserts.forEach((tid, k) => {
      const sg = segs[Math.min(segs.length - 1, 1 + Math.floor(((k + 0.5) * (segs.length - 1)) / n))];
      add(tid, sg.startTime + 0.3, Math.min(templateDefaultDur(tid), Math.max(2.5, sg.endTime - sg.startTime - 0.3)), fillTexts(tid, sg.text, project.name));
    });
  }
  if (v.outro) add('outro-card', Math.max(0, total - 5.5), 5.5, { title: 'Thanks for watching', cta: 'SUBSCRIBE FOR MORE', next: 'Next: another untold story' });
  return out.sort((a, b) => a.start - b.start);
}

/** Project updates that apply a video template style. */
export function applyVideoStyle(project: Project, id: string, opts: { templates: boolean; look: boolean; captions: boolean; sounds?: boolean }): Partial<Project> {
  const v = videoStyle(id);
  if (!v) return {};
  const up: Partial<Project> = opts.look ? applyDocStyle(project, v.look, { captions: false }) : {};
  const baseAnim = { ...DEFAULT_AUTO_ANIM, ...(project.autoAnimation || {}), ...(up.autoAnimation || {}) };
  up.autoAnimation = {
    ...baseAnim, enabled: true, kenBurns: true, motionStyle: v.motion, kenBurnsAmount: v.amount, punchIn: v.punchIn,
    transition: v.transitions.length ? 'auto' : 'none', transitionSet: v.transitions, transitionDuration: v.transitionDuration, pack: v.id,
  };
  if (opts.captions) up.captions = { ...(project.captions || { enabled: true }), enabled: project.captions?.enabled ?? true, styleId: v.caption, overrides: undefined };
  if (opts.sounds) {
    const mix = { ...DEFAULT_AUDIO_MIX, ...(project.audioMix || {}) };
    up.audioMix = { ...mix, sfx: { ...DEFAULT_AUDIO_MIX.sfx, ...(mix.sfx || {}), smart: true, flavor: flavorForPack(v.id) } };
  }
  const userTemplates = (project.templateInstances || []).filter((t) => !t.auto);
  up.templateInstances = opts.templates ? [...userTemplates, ...buildAutoTemplates(v, { ...project, templateInstances: userTemplates })].sort((a, b) => a.start - b.start) : userTemplates;
  return up;
}

const templateDefaultDur = (id: string) => templateDef(id)?.defaultDuration || 4;

/** Fill a template's text fields from a script sentence (keeps sample numbers/positions). */
function fillTexts(id: string, sentence: string, projectName: string): Record<string, string> {
  const d = templateDef(id);
  if (!d) return {};
  const kw = extractKeywords(sentence, 3);
  const proper = kw.find((w) => /^\p{Lu}/u.test(w) && !/^\d+$/.test(w));
  const year = (sentence.match(/\b(1[5-9]\d\d|20\d\d)\b/) || [])[0];
  const phrase = kw.map((w) => w[0].toUpperCase() + w.slice(1)).join(' ') || projectName;
  const short = sentence.length > 90 ? sentence.slice(0, 87).trim() + '…' : sentence;
  const out: Record<string, string> = {};
  for (const fd of d.fields) {
    const k = fd.key;
    if (['x', 'y', 'values', 'labels', 'number', 'value', 'prefix', 'suffix', 'stars'].includes(k)) continue;
    if (k === 'name' || k === 'label' || k === 'headline' || k === 'tag') out[k] = (proper || phrase).toUpperCase();
    else if (k === 'title') out[k] = d.group === 'Location & Time' ? (id === 'pl-date' ? (year || phrase) : id === 'pl-day' ? fd.def : (proper || phrase)) : d.group === 'Lower Thirds' ? (year ? `${phrase} · ${year}` : phrase) : phrase;
    else if (k === 'sub' || k === 'detail') out[k] = year || kw.slice(1).join(' · ') || '';
    else if (['text', 'quote', 'body', 'fact', 'caption'].includes(k)) out[k] = id === 'no-chat' ? fd.def : short;
  }
  return out;
}
