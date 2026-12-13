// Auto-detect the important moments in a script / transcript and suggest the
// matching documentary template for each: dates & years, money, numbers &
// statistics, places, people, quotes, questions, dramatic reveal words and
// chapter turns. Suggestions are timed to the spoken word when a transcript
// exists (else the segment start), never overlap each other or the user's own
// templates, and respect a density limit. Nothing about segments, timing or
// media is changed — this only adds template instances.
import { Project, TemplateInstance } from '../types';
import { newTemplateInstance, templateDef } from './templates';

export type MomentKind = 'date' | 'money' | 'number' | 'place' | 'person' | 'quote' | 'question' | 'reveal' | 'chapter';

export const MOMENT_KINDS: { id: MomentKind; name: string; template: string; desc: string }[] = [
  { id: 'date', name: 'Dates & years', template: 'doc-date-slate', desc: '“In 1952…”, “on March 3rd”' },
  { id: 'money', name: 'Money', template: 'doc-stat', desc: '“$4 million”, “2,000 rupees”' },
  { id: 'number', name: 'Numbers & stats', template: 'doc-stat', desc: '“2,400 people”, “90 percent”' },
  { id: 'place', name: 'Places', template: 'doc-location', desc: '“in Cairo”, “near the Bermuda coast”' },
  { id: 'person', name: 'People', template: 'doc-name-title', desc: '“Captain John Hale”, “Dr. Mary Lee”' },
  { id: 'quote', name: 'Quotes', template: 'doc-quote', desc: 'Words in quotation marks' },
  { id: 'question', name: 'Questions', template: 'doc-question', desc: 'Sentences that end with “?”' },
  { id: 'reveal', name: 'Key words', template: 'doc-keyword', desc: '“vanished”, “secret”, “murder”, “discovered”…' },
  { id: 'chapter', name: 'Chapter turns', template: 'doc-chapter', desc: '“Years later…”, “Part two”, long pauses' },
];

export interface Moment {
  id: string;
  kind: MomentKind;
  start: number;
  duration: number;
  /** what was found, e.g. "1952" or "Cairo" */
  value: string;
  sentence: string;
  templateId: string;
  texts: Record<string, string>;
  score: number;
}

export type Density = 'light' | 'normal' | 'rich';
const GAP: Record<Density, number> = { light: 16, normal: 7, rich: 3.5 };

const MONTHS = 'january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec';
const STOP_CAPS = new Set(('the a an and but or so then when while after before this that these those there here it its he she they we you i his her their our my your ' +
  'monday tuesday wednesday thursday friday saturday sunday god chapter part one two three in on at from to of for with by as is was were be been no not yes ' +
  MONTHS.split('|').join(' ')).split(/\s+/));
const TITLES = /^(mr|mrs|ms|dr|doctor|captain|capt|president|king|queen|prince|princess|detective|officer|general|sir|lord|lady|professor|prof|agent|sergeant|sgt|judge|colonel|lieutenant|pope|saint|st|emperor|sheikh|imam)\.?$/i;
const REVEAL = /\b(vanish(?:ed|es)?|disappear(?:ed|ance)?|secret(?:s|ly)?|myster(?:y|ious)|murder(?:ed|er)?|kill(?:ed|er)?|discover(?:ed|y)|reveal(?:ed|s)?|truth|hidden|classified|evidence|missing|unsolved|shocking|betray(?:ed|al)?|conspiracy|cover[- ]up|forbidden|cursed?|haunted|escaped?|ambush(?:ed)?|explosion|collapsed?|never (?:seen|found|returned)|without a trace)\b/i;
const CHAPTER = /^(chapter|part)\s+(\w+)|^(years|months|decades|days|weeks) later\b|^(meanwhile|but then|in the end|finally|it all began|the next morning|that night)\b/i;
const PLACE_PREP = /\b(in|at|from|near|across|outside|inside|off the coast of|across the|to|into|towards?)\s+((?:the\s+)?[A-Z][\w'’-]+(?:\s+(?:of\s+)?[A-Z][\w'’-]+){0,3})/g;
const MONEY = /(?:[$£€₹]\s?\d[\d,.]*(?:\s?(?:million|billion|trillion|thousand|k|m|bn))?|\d[\d,.]*\s?(?:million|billion|trillion|thousand)?\s?(?:dollars|pounds|euros|rupees|rs\.?|usd))/i;
const NUMBER = /\b(\d[\d,.]*)\s?(%|percent|per cent|million|billion|thousand|people|men|women|children|soldiers|passengers|victims|years|miles|kilometers|kilometres|km|feet|meters|metres|tons|tonnes|times|hours|days|ships|planes|cars|bodies|deaths|survivors|crew|members)\b/i;
const YEAR = /\b(1[0-9]\d\d|20\d\d)\b/;
/** "1500 kilometres", "1200 people": a number with a unit is a quantity, not a year. */
const UNIT_AFTER = /^\s*(km|kilomet\w*|miles?|met(?:er|re)s?\b|feet|ft\b|people|men|women|soldiers|species|animals|percent|%|tons?|tonnes?|kg|kilos?|pounds|degrees|°|days|hours|minutes|times|square|acres|lbs?)/i;
const isQuantity = (t: string, m: RegExpMatchArray) => UNIT_AFTER.test(t.slice((m.index ?? 0) + m[0].length));
const DATE = new RegExp(`\\b(?:(?:${MONTHS})\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?(?:${MONTHS})\\.?(?:,?\\s+\\d{4})?)\\b`, 'i');
const QUOTE = /[“"]([^”"]{12,160})[”"]/;

const cap = (s: string) => s.replace(/\s+/g, ' ').trim();
const tidy = (s: string) => s.replace(/\s+([,.;:!?])/g, '$1').replace(/\s{2,}/g, ' ').trim();
const short = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trim() + '…' : s);

interface Sentence { text: string; start: number; end: number }

/** Sentences with times: from the transcript words when there are any, else from segments. */
function sentences(project: Project): Sentence[] {
  const words = project.transcript || [];
  const out: Sentence[] = [];
  if (words.length > 5) {
    let cur: typeof words = [];
    for (const w of words) {
      cur.push(w);
      if (/[.!?]["”']?$/.test(w.word.trim()) || cur.length > 40) { out.push({ text: cur.map((x) => x.word.trim()).join(' '), start: cur[0].start, end: cur[cur.length - 1].end }); cur = []; }
    }
    if (cur.length) out.push({ text: cur.map((x) => x.word.trim()).join(' '), start: cur[0].start, end: cur[cur.length - 1].end });
    return out;
  }
  for (const sg of project.segments) {
    const parts = sg.text.split(/(?<=[.!?])\s+/).filter(Boolean);
    const len = sg.endTime - sg.startTime, total = parts.reduce((m, p) => m + p.length, 0) || 1;
    let acc = 0;
    for (const p of parts) { const a = sg.startTime + (acc / total) * len; acc += p.length; out.push({ text: p, start: a, end: sg.startTime + (acc / total) * len }); }
  }
  return out;
}

/** Time of the first transcript word inside [a, b] that starts the match. */
function wordTime(project: Project, a: number, b: number, needle: string): number {
  const first = needle.split(/\s+/)[0]?.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  if (!first) return a;
  for (const w of project.transcript || []) {
    if (w.start < a - 0.05 || w.start > b) continue;
    if (w.word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '').startsWith(first)) return w.start;
  }
  return a;
}

function people(text: string): { name: string; role: string } | null {
  const toks = text.split(/\s+/);
  for (let i = 0; i < toks.length; i++) {
    const raw = toks[i].replace(/[,.;:!?“”"()]/g, '');
    if (TITLES.test(raw) && toks[i + 1] && /^\p{Lu}/u.test(toks[i + 1])) {
      const names = [toks[i + 1], toks[i + 2]].filter((x) => x && /^\p{Lu}/u.test(x)).map((x) => x.replace(/[,.;:!?“”"()’']s?$/g, '').replace(/[,.;:!?“”"()]/g, ''));
      return { name: cap(`${raw[0].toUpperCase()}${raw.slice(1)} ${names.join(' ')}`), role: '' };
    }
    if (i === 0) continue; // sentence-initial capitals are not names
    const a = raw, b = (toks[i + 1] || '').replace(/[,.;:!?“”"()’']s?$/g, '').replace(/[,.;:!?“”"()]/g, '');
    if (/^\p{Lu}\p{Ll}+$/u.test(a) && /^\p{Lu}\p{Ll}+$/u.test(b) && !STOP_CAPS.has(a.toLowerCase()) && !STOP_CAPS.has(b.toLowerCase())) {
      const prev = (toks[i - 1] || '').toLowerCase();
      if (/^(in|at|from|to|near|across|of|the)$/.test(prev)) continue; // probably a place
      return { name: `${a} ${b}`, role: '' };
    }
  }
  return null;
}

function places(text: string): { place: string; strong: boolean } | null {
  PLACE_PREP.lastIndex = 0;
  let m: RegExpExecArray | null;
  let weak: string | null = null;
  while ((m = PLACE_PREP.exec(text))) {
    const p = m[2].replace(/^the\s+/i, '').replace(/[’']s$/, '');
    const first = p.split(/\s+/)[0].toLowerCase();
    if (STOP_CAPS.has(first) || /^\d/.test(p) || TITLES.test(first)) continue;
    // "to / into the X" is often a ship or a person, not a place
    if (/^(to|into|towards?)$/i.test(m[1])) { weak = weak || p; continue; }
    return { place: p, strong: true };
  }
  return weak ? { place: weak, strong: false } : null;
}

/** Find every candidate moment, best first. */
export function detectMoments(project: Project, opts: { kinds?: MomentKind[]; density?: Density } = {}): Moment[] {
  const kinds = new Set(opts.kinds || MOMENT_KINDS.map((k) => k.id));
  const total = project.audioDuration || project.clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0);
  const sents = sentences(project);
  const cands: Moment[] = [];
  const push = (kind: MomentKind, s: Sentence, value: string, texts: Record<string, string>, score: number, at?: number, dur?: number) => {
    if (!kinds.has(kind)) return;
    const templateId = MOMENT_KINDS.find((k) => k.id === kind)!.template;
    const def = templateDef(templateId);
    const start = Math.max(0, at ?? s.start);
    const d = Math.max(2.2, Math.min(dur ?? def?.defaultDuration ?? 4, Math.max(2.5, s.end - start + 0.8), total - start));
    if (d < 1.5) return;
    cands.push({ id: `${kind}-${Math.round(start * 100)}`, kind, start, duration: d, value, sentence: s.text, templateId, texts, score });
  };

  let prevEnd = 0;
  sents.forEach((s, i) => {
    const t = s.text;
    // chapter turns: explicit phrases or a long pause before the sentence
    const ch = t.match(CHAPTER);
    if (ch || (i > 2 && s.start - prevEnd > 1.4)) {
      const n = cands.filter((c) => c.kind === 'chapter').length + 2;
      const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][Math.min(9, n - 1)];
      const head = short(t.replace(CHAPTER, '').replace(/^[,\s]+/, '').split(/\s+/).slice(0, 5).join(' ').replace(/[.,;:!?]+$/, ''), 40);
      push('chapter', s, ch?.[0] || 'pause', { num: `Part ${roman}`, title: head ? head[0].toUpperCase() + head.slice(1) : `Part ${roman}` }, ch ? 3.2 : 2.2, s.start, 3.5);
    }
    prevEnd = s.end;
    const q = t.match(QUOTE);
    if (q) push('quote', s, q[1], { quote: q[1].trim().replace(/[,;:]+$/, ''), who: '' }, 3, s.start, Math.max(4.5, Math.min(8, q[1].split(/\s+/).length * 0.42)));
    if (/\?\s*["”']?$/.test(t) && t.split(/\s+/).length >= 4) push('question', s, t, { question: short(t, 90) }, 2.4, wordTime(project, s.start, s.end, t), 3.8);
    const ym = t.match(YEAR);
    const dm = t.match(DATE) || (ym && !isQuantity(t, ym) ? ym : null);
    if (dm) {
      const at = wordTime(project, s.start, s.end, dm[0]);
      const rest = short(t.replace(dm[0], '').replace(/^[,\s]*(in|on|by|during|of)\s+/i, '').replace(/\s+(in|on|by)\s*[,.]?$/i, '').replace(/[.?!]+$/, '').trim(), 46);
      push('date', s, dm[0], { date: dm[0].replace(/,\s*/, ', '), caption: rest }, 3, at, 4);
    }
    const mm = t.match(MONEY);
    if (mm) {
      const raw = mm[0];
      const cur = (raw.match(/[$£€₹]/) || [''])[0] || (/dollars|usd/i.test(raw) ? '$' : /pounds/i.test(raw) ? '£' : /euros/i.test(raw) ? '€' : /rupees|rs/i.test(raw) ? '₹' : '');
      const num = (raw.match(/\d[\d,.]*/) || ['0'])[0].replace(/[.,]$/, '');
      const unit = (raw.match(/million|billion|trillion|thousand|bn|k\b|m\b/i) || [''])[0];
      const suffix = unit ? ' ' + unit.toLowerCase().replace(/^bn$/, 'billion').replace(/^m$/, 'million').replace(/^k$/, 'thousand') : '';
      push('money', s, raw, { value: num, prefix: cur, suffix, label: short(tidy(t.replace(raw, '…').replace(/[.?!]+$/, '')), 48) }, 3, wordTime(project, s.start, s.end, raw), 4.5);
    } else {
      const nm = t.match(NUMBER);
      if (nm && (!YEAR.test(nm[1]) || isQuantity(t, t.match(YEAR)!))) {
        const unit = nm[2].toLowerCase();
        const pct = unit === '%' || unit.startsWith('per');
        push('number', s, nm[0], { value: nm[1].replace(/[.,]$/, ''), prefix: '', suffix: pct ? '%' : /million|billion|thousand/.test(unit) ? ' ' + unit : '', label: pct ? short(tidy(t.replace(nm[0], '').replace(/[.?!]+$/, '')), 48) : unit }, 2.6, wordTime(project, s.start, s.end, nm[1]), 4.5);
      }
    }
    const pl = places(t);
    if (pl) push('place', s, pl.place, { place: pl.place, detail: (t.match(YEAR) || [''])[0] }, pl.strong ? 2.2 : 1.2, wordTime(project, s.start, s.end, pl.place), 4);
    const pe = people(t);
    if (pe) push('person', s, pe.name, { name: pe.name, role: '' }, 2.5, wordTime(project, s.start, s.end, pe.name.split(' ').slice(-2).join(' ')), 4.5);
    const rv = t.match(REVEAL);
    if (rv) {
      const word = rv[0].toLowerCase().startsWith('never') || rv[0].includes(' ') ? rv[0] : rv[0][0].toUpperCase() + rv[0].slice(1);
      const after = t.slice((rv.index || 0) + rv[0].length).replace(/^[,\s]+/, '').split(/\s+/).slice(0, 5).join(' ').replace(/[.?!,;:]+$/, '');
      push('reveal', s, rv[0], { word, sub: after }, 1.8, wordTime(project, s.start, s.end, rv[0]), 3.2);
    }
  });
  return cands.sort((a, b) => b.score - a.score || a.start - b.start);
}

/** Choose moments that respect the density gap and don't overlap existing (non-detected) templates. */
export function pickMoments(project: Project, cands: Moment[], density: Density = 'normal'): Moment[] {
  const gap = GAP[density];
  const total = project.audioDuration || 0;
  const taken: [number, number][] = (project.templateInstances || []).filter((t) => !t.detected).map((t) => [t.start, t.start + t.duration]);
  const chosen: Moment[] = [];
  const perKind = new Map<string, number>();
  for (const c0 of cands) {
    const c = { ...c0 };
    const a = c.start;
    let b = c.start + c.duration;
    if (total && b > total + 0.01) continue;
    // something already on screen when this one would start → skip
    if (taken.some(([x, y]) => x <= a + 0.01 && a < y + 0.15)) continue;
    // something starts during it → shorten to end just before (min 2.4 s)
    const next = taken.filter(([x]) => x > a).reduce((m, [x]) => Math.min(m, x), Infinity);
    if (b > next - 0.3) {
      const d = next - 0.3 - a;
      if (d < 2.4) continue;
      c.duration = Math.round(d * 100) / 100; b = a + c.duration;
    }
    if (chosen.some((m) => Math.abs(m.start - a) < gap)) continue;
    // no single kind takes over the whole video
    const n = perKind.get(c.kind) || 0;
    if (n >= Math.max(3, Math.ceil(chosen.length * 0.45) + 1)) continue;
    perKind.set(c.kind, n + 1);
    chosen.push(c); taken.push([a, b]);
  }
  return chosen.sort((x, y) => x.start - y.start);
}

const LABEL_SKIP = new Set(['a', 'an', 'the', 'of', 'in', 'on', 'at', 'to', 'for', 'and', 'or', 'here', 'there', 'have', 'has', 'had', 'been', 'was', 'were', 'is', 'are', 'be', 'that', 'which', 'who', 'it', 'its', 'than', 'more', 'over', 'about', 'some', 'every', 'all']);
/** A short label for a big number: the few meaningful words right after it ("90 percent of the species here have never been studied" → "species never studied"). */
function shortStatLabel(m: Moment, tx: Record<string, string>): string {
  const sent = m.sentence || '';
  const at = m.value ? sent.indexOf(m.value) : -1;
  const after = (at >= 0 ? sent.slice(at + m.value.length) : tx.label || '').replace(/[.?!]+$/, '');
  const unit = (tx.suffix || '').trim().toLowerCase();
  const words = after.split(/\s+/).map((w) => w.replace(/[^\p{L}\p{N}'-]/gu, '')).filter(Boolean)
    .filter((w, i) => !(i === 0 && (w.toLowerCase() === unit || /^(percent|per|cent|%)$/i.test(w))))
    .filter((w) => !LABEL_SKIP.has(w.toLowerCase()));
  const out = words.slice(0, 4).join(' ');
  return out || (tx.label || '').split(/\s+/).slice(0, 4).join(' ');
}

/** Explorer-look equivalents of the documentary templates (same meaning, YouTube-documentary graphics). */
function explorerVersion(m: Moment): { id: string; texts: Record<string, string> } | null {
  const tx = m.texts;
  if (m.templateId === 'doc-stat') return { id: 'ex-stat', texts: { value: tx.value ?? '', prefix: tx.prefix ?? '', suffix: tx.suffix ?? '', label: shortStatLabel(m, tx) } };
  if (m.templateId === 'doc-keyword') { const word = tx.word || m.value; return { id: 'ex-keyword', texts: { text: [word, tx.sub].filter(Boolean).join(' '), highlight: word } }; }
  if (m.templateId === 'doc-location') return { id: 'ex-ping', texts: { place: tx.place || m.value, coords: tx.detail || '' } };
  return null;
}

/** The same moment in a Documentary pack's own graphics (pk<n>-<kind>). */
export function momentToPack(m: Moment, packN: number): TemplateInstance | null {
  const tx = m.texts;
  const short = (x: string, n: number) => x.split(/\s+/).slice(0, n).join(' ').replace(/[,;:]$/, '');
  let kind: string, texts: Record<string, string>;
  switch (m.kind) {
    case 'date': kind = 'date'; texts = { date: tx.date || m.value, caption: tx.caption || short(m.sentence, 7) }; break;
    case 'money': case 'number': kind = 'stat'; texts = { value: tx.value ?? m.value, prefix: tx.prefix ?? '', suffix: tx.suffix ?? '', label: shortStatLabel(m, tx) }; break;
    case 'place': kind = 'label'; texts = { name: tx.place || m.value, sub: tx.detail || '' }; break;
    case 'person': kind = 'label'; texts = { name: tx.name || m.value, sub: tx.role || '' }; break;
    case 'quote': kind = 'quote'; texts = { quote: tx.quote || m.value, who: tx.who || '' }; break;
    case 'chapter': kind = 'chapter'; texts = { num: tx.num || 'Chapter', title: tx.title || short(m.sentence, 5) }; break;
    case 'question': kind = 'statement'; texts = { text: short(tx.question || m.sentence, 9), highlight: '' }; break;
    default: { const word = tx.word || m.value; kind = 'statement'; texts = { text: [word, tx.sub].filter(Boolean).join(' '), highlight: word }; }
  }
  const id = `pk${packN}-${kind}`;
  if (!templateDef(id)) return null;
  const inst = newTemplateInstance(id, m.start);
  inst.duration = Math.min(m.duration, templateDef(id)!.defaultDuration + 0.5);
  inst.texts = { ...inst.texts, ...texts };
  inst.detected = m.kind;
  return inst;
}

export function momentToInstance(m: Moment, explorer = false): TemplateInstance {
  const ex = explorer ? explorerVersion(m) : null;
  const inst = newTemplateInstance(ex ? ex.id : m.templateId, m.start);
  inst.duration = ex ? Math.min(m.duration, templateDef(ex.id)?.defaultDuration ?? m.duration) : m.duration;
  inst.texts = { ...inst.texts, ...(ex ? ex.texts : m.texts) };
  inst.detected = m.kind;
  return inst;
}
