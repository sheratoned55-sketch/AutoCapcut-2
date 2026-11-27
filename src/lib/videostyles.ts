// Video template styles = animation packs. Each one decides HOW the video
// moves and is structured: camera-motion engine, transitions, punch-ins,
// caption style, a matching documentary look, and story templates placed
// automatically (intro, chapter cards, labels, fact boxes, timeline, outro).
// Never touches segments, timings or media.
import { MotionStyleId, Project, TemplateInstance } from '../types';
import { DEFAULT_AUTO_ANIM } from './fx';
import { applyDocStyle } from './docstyles';
import { newTemplateInstance } from './templates';
import { extractKeywords } from './text';

export interface VideoStyle {
  id: string;
  name: string;
  desc: string;
  motion: MotionStyleId;
  amount: number;
  transitions: string[];
  transitionDuration: number;
  punchIn: boolean;
  caption: string;
  look: string;
  intro?: 'title-card' | 'cinematic-intro' | 'hook' | 'photo-stack';
  chapters?: number;
  labels?: number;
  facts?: number;
  timeline?: boolean;
  newspaper?: boolean;
  documentZoom?: boolean;
  outro?: boolean;
}

export const VIDEO_STYLES: VideoStyle[] = [
  { id: 'documentary', name: 'Documentary', desc: 'Calm Ken Burns, dissolves, title + location labels', motion: 'documentary', amount: 0.09, transitions: ['dissolve'], transitionDuration: 0.6, punchIn: false, caption: 'doc-serif', look: 'history-channel', intro: 'title-card', labels: 4, outro: true },
  { id: 'storytelling', name: 'Storytelling', desc: 'Soft reveals, slow push, chapter cards that tell the story', motion: 'storytelling', amount: 0.1, transitions: ['dissolve', 'fade-black'], transitionDuration: 0.8, punchIn: false, caption: 'karaoke', look: 'nat-geo', intro: 'cinematic-intro', chapters: 4, outro: true },
  { id: 'trailer', name: 'Cinematic Trailer', desc: 'Building push-ins, zoom cuts & black fades', motion: 'trailer', amount: 0.1, transitions: ['zoom-cut', 'fade-black', 'zoom-blur'], transitionDuration: 0.35, punchIn: true, caption: 'big-hook', look: 'cinematic-epic', intro: 'cinematic-intro', outro: true },
  { id: 'viral', name: 'Shorts / Viral', desc: 'Zoom-pop on every cut, hook title, bold captions', motion: 'viral', amount: 0.12, transitions: ['zoom-cut', 'whip-left', 'zoom-in'], transitionDuration: 0.25, punchIn: true, caption: 'hormozi', look: 'youtube-explainer', intro: 'hook' },
  { id: 'true-crime', name: 'True Crime Investigation', desc: 'Handheld sway, film burns, case-file inserts', motion: 'handheld', amount: 0.1, transitions: ['film-burn', 'fade-black'], transitionDuration: 0.5, punchIn: true, caption: 'karaoke', look: 'true-crime', intro: 'title-card', labels: 3, documentZoom: true, outro: true },
  { id: 'news', name: 'News Report', desc: 'Slide-in shots, location labels, ticker captions', motion: 'news', amount: 0.08, transitions: ['slide-left', 'push-up'], transitionDuration: 0.35, punchIn: false, caption: 'ticker', look: 'modern-clean', labels: 5, newspaper: true },
  { id: 'explainer', name: 'Explainer', desc: 'Bouncy pop-ins, fact boxes, quick cuts', motion: 'explainer', amount: 0.08, transitions: ['zoom-cut', 'slide-left'], transitionDuration: 0.3, punchIn: true, caption: 'word-pop', look: 'youtube-explainer', intro: 'hook', facts: 3, outro: true },
  { id: 'history', name: 'History Lesson', desc: 'Archive look, timeline of the years, newspaper headline', motion: 'documentary', amount: 0.07, transitions: ['dissolve'], transitionDuration: 0.7, punchIn: false, caption: 'doc-serif', look: 'national-archive', intro: 'title-card', timeline: true, newspaper: true, labels: 3, outro: true },
  { id: 'mystery', name: 'Mystery / Suspense', desc: 'Slow cinematic roll, black fades, chapters', motion: 'cinematic', amount: 0.1, transitions: ['fade-black', 'film-burn'], transitionDuration: 0.7, punchIn: true, caption: 'glitch', look: 'horror', intro: 'cinematic-intro', chapters: 3, outro: true },
  { id: 'memories', name: 'Memories Slideshow', desc: 'Smooth pans, long dissolves, photo-stack intro', motion: 'slideshow', amount: 0.1, transitions: ['dissolve'], transitionDuration: 1.0, punchIn: false, caption: 'minimal', look: 'old-photo-album', intro: 'photo-stack' },
  { id: 'dreamy', name: 'Dreamy Story', desc: 'Floating motion, glow, slow fades', motion: 'dreamy', amount: 0.1, transitions: ['dissolve', 'fade-white'], transitionDuration: 1.0, punchIn: false, caption: 'fade-line', look: 'dreamy-ai', intro: 'cinematic-intro', chapters: 3 },
  { id: 'vlog', name: 'Handheld Vlog', desc: 'Camera sway, quick slides, playful captions', motion: 'handheld', amount: 0.08, transitions: ['slide-left', 'whip-left'], transitionDuration: 0.3, punchIn: true, caption: 'bounce', look: 'camcorder' },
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
  if (v.outro) add('outro-card', Math.max(0, total - 5.5), 5.5, { title: 'Thanks for watching', cta: 'SUBSCRIBE FOR MORE', next: 'Next: another untold story' });
  return out.sort((a, b) => a.start - b.start);
}

/** Project updates that apply a video template style. */
export function applyVideoStyle(project: Project, id: string, opts: { templates: boolean; look: boolean; captions: boolean }): Partial<Project> {
  const v = videoStyle(id);
  if (!v) return {};
  const up: Partial<Project> = opts.look ? applyDocStyle(project, v.look, { captions: false }) : {};
  const baseAnim = { ...DEFAULT_AUTO_ANIM, ...(project.autoAnimation || {}), ...(up.autoAnimation || {}) };
  up.autoAnimation = {
    ...baseAnim, enabled: true, kenBurns: true, motionStyle: v.motion, kenBurnsAmount: v.amount, punchIn: v.punchIn,
    transition: v.transitions.length ? 'auto' : 'none', transitionSet: v.transitions, transitionDuration: v.transitionDuration, pack: v.id,
  };
  if (opts.captions) up.captions = { ...(project.captions || { enabled: true }), enabled: project.captions?.enabled ?? true, styleId: v.caption, overrides: undefined };
  const userTemplates = (project.templateInstances || []).filter((t) => !t.auto);
  up.templateInstances = opts.templates ? [...userTemplates, ...buildAutoTemplates(v, { ...project, templateInstances: userTemplates })].sort((a, b) => a.start - b.start) : userTemplates;
  return up;
}
