// Builds the v2 render hooks (auto motion, punch-ins, grade, grain, vignette,
// templates, captions) + the SFX event list from a project. Both the live
// monitor and the MP4 exporter call this, so preview == export.
import { CaptionStyleDef, Clip, ClipTransition, MediaItem, MotionStyleId, Project, TemplateInstance, EditIntensity } from '../types';
import { TimelineRenderCtx, DrawSource } from './render';
import { motionTransform, DEFAULT_AUTO_ANIM, DEFAULT_GRADE, drawGrain, drawGradeTints, drawVignette, gradeFilter, kenBurnsPlan, kenBurnsTransform, meanLuminance, punchScale } from './fx';
import { buildCaptionLines, CapLine, drawCaptions, resolveCaptionStyle, toCallouts } from './captions';
import { drawTemplate, templateDef } from './templates';
import { TimeRemap, SfxEvent, DEFAULT_AUDIO_MIX } from './audiomix';
import { transitionDefaultDuration } from './transitions';
import { drawFilmFx, drawFilmFrame, hasFilm, weaveOffset } from './filmfx';
import { designSounds, flavorForPack, SoundFlavor } from './sounddesign';

export interface ComposeResult {
  transitions: Record<string, ClipTransition>;
  hooks: Pick<TimelineRenderCtx, 'motion' | 'punch' | 'filterFor'>;
  captionLines: CapLine[];
  /** full subtitle lines (for SRT), also when the on-screen style shows keyword callouts */
  srtLines: CapLine[];
  captionStyle: CaptionStyleDef;
  punchTimes: number[];
  sfx: SfxEvent[];
  remap: TimeRemap;
}

const AUTO_SETS: Record<string, string[]> = {
  documentary: ['dissolve'],
  'true-crime': ['film-burn', 'fade-black', 'dissolve'],
  'ai-story': ['zoom-cut', 'dissolve', 'zoom-in'],
  energetic: ['zoom-cut', 'slide-left', 'whip-left', 'zoom-blur'],
};
const KIND_TO_ID: Record<string, string> = { crossfade: 'dissolve', 'zoom-cut': 'zoom-cut', 'film-burn': 'film-burn', slide: 'slide-left' };

/** Small deterministic hash → 0..1 (same project gives the same edit every time). */
function h01(...parts: (string | number)[]): number {
  let h = 2166136261;
  for (const ch of parts.join('|')) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 100000) / 100000;
}

/**
 * Editing intensity on top of the chosen style. 'professional' (default) is
 * the style exactly as designed; the others scale camera-move strength, shot
 * length, punch-ins and transition length. Image timing never changes.
 */
export const INTENSITY: Record<EditIntensity, { name: string; desc: string; amount: number; shot: number; defShot: number; punch: boolean | null; trans: number }> = {
  minimal: { name: 'Minimal', desc: 'Gentle moves, long shots, no punch-ins', amount: 0.55, shot: 1.5, defShot: 0, punch: false, trans: 1.2 },
  professional: { name: 'Professional', desc: 'The style exactly as designed', amount: 1, shot: 1, defShot: 0, punch: null, trans: 1 },
  dynamic: { name: 'Dynamic', desc: 'Stronger moves, shorter shots, punch-ins on key words', amount: 1.25, shot: 0.8, defShot: 3.5, punch: true, trans: 0.85 },
  'high-retention': { name: 'High Retention', desc: 'Fast shot rhythm, strong moves and punch-ins to hold attention', amount: 1.4, shot: 0.65, defShot: 2.5, punch: true, trans: 0.7 },
  cinematic: { name: 'Cinematic', desc: 'Slow, smooth moves, long shots, longer transitions', amount: 0.8, shot: 1.3, defShot: 5, punch: false, trans: 1.4 },
};

/** Auto animation settings with the editing intensity applied. */
export function effectiveAutoAnim(project: Project) {
  const aa = { ...DEFAULT_AUTO_ANIM, ...(project.autoAnimation || {}) };
  const I = INTENSITY[aa.intensity || 'professional'];
  if (!I || aa.intensity === 'professional' || !aa.intensity) return aa;
  return {
    ...aa,
    kenBurnsAmount: Math.max(0.01, Math.min(0.3, aa.kenBurnsAmount * I.amount)),
    shotLength: aa.shotLength ? Math.max(1.5, aa.shotLength * I.shot) : I.defShot,
    punchIn: I.punch === null ? aa.punchIn : I.punch,
    transitionDuration: Math.max(0.15, Math.min(2, aa.transitionDuration * I.trans)),
  };
}

/** Transitions that suit a calm documentary edit. */
const SOFT = new Set(['dissolve', 'fade-black', 'fade-white', 'film-burn', 'light-leak', 'wipe-left', 'flash-black', 'flash-white']);

export function transitionPacing(project: Project): 'documentary' | 'every-cut' | 'hard-cut' {
  const aa = effectiveAutoAnim(project);
  if (aa.pacing) return aa.pacing;
  const set = aa.transitionSet?.length ? aa.transitionSet : AUTO_SETS[aa.style || 'documentary'] || ['dissolve'];
  return aa.transition === 'auto' && set.every((t) => SOFT.has(t)) ? 'documentary' : 'every-cut';
}

/** Silence (seconds) in the narration around time t (gap between the last word before and the first word after). */
function pauseAt(words: { start: number; end: number }[], t: number): number | null {
  if (!words.length) return null;
  let lo = 0, hi = words.length - 1, idx = words.length;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (words[mid].start >= t - 0.3) { idx = mid; hi = mid - 1; } else lo = mid + 1; }
  const next = words[idx];
  const prev = idx > 0 ? words[idx - 1] : null;
  if (!next || !prev) return 1.5;
  return Math.max(0, next.start - prev.end);
}

export function effectiveTransitions(project: Project): Record<string, ClipTransition> {
  const user = project.transitions || {};
  const aa = effectiveAutoAnim(project);
  if (!aa.enabled || aa.transition === 'none') return user;
  const out: Record<string, ClipTransition> = { ...user };
  const set = aa.transition === 'auto'
    ? (aa.transitionSet?.length ? aa.transitionSet : AUTO_SETS[aa.style || 'documentary'] || ['dissolve'])
    : [KIND_TO_ID[aa.transition] || 'dissolve'];
  const clips = project.clips;
  const pacing = transitionPacing(project);
  const words = [...(project.transcript || [])].sort((a, b) => a.start - b.start);
  const chapters = (project.templateInstances || []).filter((t) => /chapter/.test(t.templateId)).map((t) => t.start);
  const soft = set.filter((t) => t !== 'fade-black');
  let last = '';
  const pick = (pool: string[], i: number) => {
    const opts = pool.length > 1 ? pool.filter((t) => t !== last) : pool;
    return opts[Math.floor(h01(project.id || 'p', i) * opts.length) % opts.length];
  };
  for (let i = 1; i < clips.length; i++) {
    const c = clips[i], prev = clips[i - 1];
    if (out[c.media.id]) continue;
    if (c.media.id === prev.media.id) continue; // same image extended — no transition
    let id: string | null;
    let dur = aa.transitionDuration;
    if (pacing === 'hard-cut') {
      // modern YouTube documentary: ~95% straight cuts on the narration; a dip
      // to black at a chapter or a long pause, a short dissolve only now and
      // then on a clear pause between sentences
      const newSentence = c.segmentIndex !== prev.segmentIndex;
      const pause = pauseAt(words, c.start);
      const chapter = chapters.some((t) => Math.abs(t - c.start) < 1.2);
      if (newSentence && (chapter || (pause !== null && pause >= 1.6))) { id = aa.chapterTransition || 'fade-black'; dur = 0.6; }
      else if (newSentence && pause !== null && pause >= 1.0 && h01(project.id || 'p', 'hc', i) < 0.3) { id = 'dissolve'; dur = 0.4; }
      else id = null;
    } else if (pacing === 'documentary') {
      // documentary grammar: cut inside a sentence, dissolve on a pause, dip to black at a chapter
      const newSentence = c.segmentIndex !== prev.segmentIndex;
      const pause = pauseAt(words, c.start);
      const chapter = chapters.some((t) => Math.abs(t - c.start) < 1.2);
      if (newSentence && (chapter || (pause !== null && pause >= 1.2))) { id = aa.chapterTransition || 'fade-black'; dur = Math.max(dur || 0, 0.7); }
      else if (newSentence && (pause === null || pause >= 0.35)) {
        // mostly a plain dissolve; the style's own flavour (film burn, light leak…) now and then
        const flavour = soft.filter((t) => t !== 'dissolve');
        id = !flavour.length || h01(project.id || 'p', 'soft', i) < 0.6 ? 'dissolve' : pick(flavour, i);
      }
      else id = null; // straight cut
    } else id = pick(set, i);
    if (!id) continue;
    last = id;
    const d = Math.min(dur || transitionDefaultDuration(id), c.duration * 0.45, prev.duration * 0.45);
    if (d > 0.08) out[c.media.id] = { transId: id, duration: d };
  }
  return out;
}

/** Keyword moments (transcript keywords), spaced ≥ 3 s apart. */
function keywordTimes(lines: CapLine[], minGap = 3): number[] {
  const out: number[] = [];
  for (const l of lines) for (const w of l.words) {
    if (!w.key) continue;
    if (out.length && w.start - out[out.length - 1] < minGap) continue;
    out.push(w.start);
  }
  return out;
}

export function composeProject(project: Project, captionPresets: CaptionStyleDef[] = []): ComposeResult {
  const clips: Clip[] = project.clips;
  const aa = effectiveAutoAnim(project);
  const grade = { ...DEFAULT_GRADE, ...(project.grade || {}) };
  const mix = { ...DEFAULT_AUDIO_MIX, ...(project.audioMix || {}), sfx: { ...DEFAULT_AUDIO_MIX.sfx, ...(project.audioMix?.sfx || {}) } };
  const capSet = project.captions;
  const captionStyle = resolveCaptionStyle(capSet, captionPresets);
  const hidden = capSet?.hiddenLines || [];
  const templates = [...(project.templateInstances || [])].sort((a, b) => a.start - b.start);
  const built = buildCaptionLines(project.transcript || [], project.segments || [], captionStyle.maxWords, capSet);
  // callouts give way to template graphics (one piece of text on screen at a time)
  const callouts = captionStyle.callout
    ? toCallouts(built, 2.6, templates.map((t) => [t.start, t.start + t.duration] as [number, number]))
      .filter((l) => !templates.some((t) => l.start < t.start + t.duration && t.start < l.end))
    : null;
  const captionLines = (callouts || built)
    .filter((l) => !hidden.some((h) => Math.abs(h - l.start) < 0.02));
  const srtLines = callouts ? built : captionLines;
  const total = Math.max(project.audioDuration || 0, clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0));
  const remap = new TimeRemap(total, project.silence?.enabled ? project.silence.cuts : []);

  const kwTimes = keywordTimes(captionLines);
  const punchTimes = aa.enabled && aa.punchIn ? kwTimes : [];

  // Ken Burns plan keyed by clip index (never same move twice in a row).
  const plan = aa.enabled && aa.kenBurns ? kenBurnsPlan(clips.length, (project.id || 'x').length * 13 + clips.length) : [];

  const hooks: ComposeResult['hooks'] = {};
  if (plan.length) {
    const ms = aa.motionStyle || 'documentary';
    const set = (aa.motionSet || []).filter(Boolean);
    if (set.length > 1) {
      // The style's moves, mixed image by image without a visible pattern: no
      // move repeats within the last three images, tall pictures prefer tilts,
      // wide ones pans, and each image moves at its own slightly different
      // strength (an extended image keeps its move).
      const moveOf: number[] = [];
      const chosen: { m: MotionStyleId; amt: number }[] = [];
      const TALL: MotionStyleId[] = ['tilt-up', 'tilt-down', 'slow-reveal', 'float-up'];
      const WIDE: MotionStyleId[] = ['slideshow', 'parallax', 'diagonal-drift', 'documentary'];
      let k = -1;
      clips.forEach((c, i) => {
        if (i === 0 || c.media.id !== clips[i - 1].media.id) {
          k++;
          const recent = chosen.slice(-3).map((x) => x.m);
          let pool = set.filter((m) => !recent.includes(m));
          const w = c.media.width || 0, hgt = c.media.height || 0;
          const pref = w && hgt ? (hgt > w * 1.1 ? TALL : w > hgt * 1.9 ? WIDE : null) : null;
          if (pref) { const p2 = pool.filter((m) => pref.includes(m)); if (p2.length) pool = p2; }
          if (!pool.length) pool = set;
          const m = pool[Math.floor(h01(project.id || 'p', 'move', k) * pool.length) % pool.length];
          chosen.push({ m, amt: aa.kenBurnsAmount * (0.8 + 0.4 * h01(project.id || 'p', 'amt', k)) });
        }
        moveOf.push(k);
      });
      hooks.motion = (c, idx, localT) => {
        const ch = chosen[moveOf[idx] ?? 0] || { m: set[0], amt: aa.kenBurnsAmount };
        return ch.m === 'documentary' ? kenBurnsTransform(plan[idx] ?? 0, localT, c.duration, ch.amt)
          : motionTransform(ch.m, plan[idx] ?? 0, idx, localT, c.duration, ch.amt);
      };
    } else hooks.motion = ms === 'documentary'
      ? (c, idx, localT) => kenBurnsTransform(plan[idx] ?? 0, localT, c.duration, aa.kenBurnsAmount)
      : (c, idx, localT) => motionTransform(ms, plan[idx] ?? 0, idx, localT, c.duration, aa.kenBurnsAmount);
  }
  // Shot rhythm: a long image becomes several shots (hard cut to a new framing
  // with its own move) — like a documentary editor re-framing the same photo.
  // Only the picture changes; the image's start, length and order stay as they are.
  const L = aa.shotLength || 0;
  if (hooks.motion && L > 0) {
    const inner = hooks.motion;
    const moves = (aa.motionSet || []).filter(Boolean) as MotionStyleId[];
    const pool: MotionStyleId[] = moves.length ? moves : [aa.motionStyle || 'documentary'];
    const pid = project.id || 'p';
    hooks.motion = (c, idx, localT) => {
      if (!c.isImage) return inner(c, idx, localT);
      const Le = c.start < 30 ? L * 0.75 : L; // the hook runs a little faster
      const n = c.duration >= Le * 1.6 ? Math.max(2, Math.round(c.duration / Le)) : 1;
      if (n === 1) return inner(c, idx, localT);
      const seg = c.duration / n;
      const j = Math.min(n - 1, Math.floor(localT / seg));
      const lt = localT - j * seg;
      if (j === 0) return inner({ ...c, duration: seg }, idx, lt);
      const key = c.media.id + '@' + Math.round(c.start * 100);
      const prevM = j > 1 ? pool[Math.floor(h01(pid, 'sm', key, j - 1) * pool.length) % pool.length] : null;
      let m = pool[Math.floor(h01(pid, 'sm', key, j) * pool.length) % pool.length];
      if (m === prevM && pool.length > 1) m = pool[(pool.indexOf(m) + 1) % pool.length];
      const tf = m === 'documentary'
        ? kenBurnsTransform(Math.floor(h01(pid, 'kb', key, j) * 8), lt, seg, aa.kenBurnsAmount)
        : motionTransform(m, Math.floor(h01(pid, 'kb', key, j) * 8), idx + j, lt, seg, aa.kenBurnsAmount);
      // framing: close-ups on odd shots, medium on even ones; aimed at a part of the picture (biased to the upper half, where faces and subjects usually are)
      const s = j % 2 === 1 ? 1.3 + 0.14 * h01(pid, 'fs', key, j) : 1.12 + 0.08 * h01(pid, 'fs', key, j);
      const room = ((s - 1) / 2) * 0.85;
      return { ...tf, scale: tf.scale * s, translateX: tf.translateX + (h01(pid, 'fx', key, j) * 2 - 1) * room, translateY: tf.translateY + (0.1 + 0.55 * h01(pid, 'fy', key, j)) * room };
    };
  }
  if (punchTimes.length) hooks.punch = (t) => punchScale(t, punchTimes);

  const anyGrade = grade.preset !== 'none' || grade.adaptive || Object.keys(grade.perClip || {}).length > 0;
  if (anyGrade) {
    hooks.filterFor = (mediaId: string, src: DrawSource | null) => {
      const preset = grade.perClip?.[mediaId] || grade.preset;
      if (preset === 'none' && !grade.adaptive) return 'none';
      const lum = grade.adaptive && src ? meanLuminance(src as CanvasImageSource) : null;
      return gradeFilter(grade, preset, lum);
    };
  }

  // sfx events (source time)
  const sfx: SfxEvent[] = [];
  const effTrans = effectiveTransitions(project);
  if (mix.sfx.smart) {
    sfx.push(...designSounds({
      clips, transitions: effTrans, templates, keywordTimes: keywordTimes(captionLines, 1.2),
      flavor: (mix.sfx.flavor as SoundFlavor) || flavorForPack(aa.pack),
      everyCut: mix.sfx.everyCut, keywordDensity: mix.sfx.keywordDensity, templateText: mix.sfx.templateText,
    }));
  } else {
  if (mix.sfx.whoosh) for (let i = 1; i < clips.length; i++) if (clips[i].segmentIndex !== clips[i - 1].segmentIndex && clips[i].media.id !== clips[i - 1].media.id) sfx.push({ time: clips[i].start, kind: mix.sfx.onCut || 'whoosh' });
  if (mix.sfx.reveal) for (const t of templates) sfx.push({ time: t.start, kind: mix.sfx.onTemplate || 'reveal' });
  if (mix.sfx.click) for (const t of kwTimes) sfx.push({ time: t, kind: mix.sfx.onKeyword || 'click' });
  }
  const muted = mix.sfx.muted || [];
  if (muted.length) for (let i = sfx.length - 1; i >= 0; i--) if (muted.some((m) => Math.abs(m - sfx[i].time) < 0.02)) sfx.splice(i, 1);
  for (const e of mix.sfxEvents || []) sfx.push({ time: e.time, kind: e.kind });
  sfx.sort((a, b) => a.time - b.time);

  return {
    transitions: effTrans,
    hooks,
    captionLines, srtLines,
    captionStyle,
    punchTimes,
    sfx,
    remap,
  };
}

/**
 * Bind the overlay pass to a concrete frame size + source resolver. Separate
 * from composeProject so the monitor can re-bind cheaply when sources change.
 */
export function bindPost(project: Project, comp: ComposeResult, getSource: (id: string) => DrawSource | null, W: number, H: number): TimelineRenderCtx['post'] | undefined {
  const grade = { ...DEFAULT_GRADE, ...(project.grade || {}) };
  const templates = [...(project.templateInstances || [])].sort((a, b) => a.start - b.start);
  const capOn = !!project.captions?.enabled;
  const animate = project.captions?.animate !== false;
  const clips = project.clips;
  const film = hasFilm(grade.film) ? grade.film! : null;
  if (!(grade.preset !== 'none' || Object.keys(grade.perClip || {}).length || grade.grain || grade.vignette || templates.length || capOn || film)) return undefined;
  // Per template, once (not every frame): the clip under its start, the next
  // distinct clip, and its photo-slot images.
  const tplSources = templates.map((t) => templateSources(project, t));
  return (ctx, time, clip, idx) => {
    const preset = clip ? (grade.perClip?.[clip.media.id] || grade.preset) : grade.preset;
    if (preset !== 'none' && !(grade as { tintsBaked?: boolean }).tintsBaked) drawGradeTints(ctx, preset, grade.intensity ?? 1, W, H);
    if (film) drawFilmFx(ctx, time, W, H, film);
    if (grade.vignette) drawVignette(ctx, grade.vignetteStrength, W, H);
    if (grade.grain) drawGrain(ctx, time, grade.grainStrength, W, H);
    if (film) drawFilmFrame(ctx, time, W, H, film);
    for (let n = 0; n < templates.length; n++) {
      const t = templates[n];
      if (time < t.start) break;
      if (time >= t.start + t.duration) continue;
      const src = tplSources[n];
      const c0id = src.c0 ?? (clips[Math.max(0, idx)]?.media.id || null);
      const photos = src.slots.length ? src.slots.map((id) => (id ? getSource(id) : null)) : undefined;
      drawTemplate(ctx, t, time, W, H, c0id ? getSource(c0id) : null, src.c1 ? getSource(src.c1) : null, photos, project.templateLook);
    }
    if (capOn) drawCaptions(ctx, time, comp.captionLines, comp.captionStyle, W, H, animate);
  };
}

/** Full render context for a frame size — one call for monitor or export. */
export function buildRenderCtx(project: Project, comp: ComposeResult, getSource: (id: string) => DrawSource | null, W: number, H: number): TimelineRenderCtx {
  return {
    clips: project.clips,
    animCfgs: project.clipAnimations || {},
    transitions: comp.transitions,
    getSource,
    W, H,
    fit: project.videoExport?.imageFit || 'cover',
    motion: comp.hooks.motion,
    punch: comp.hooks.punch,
    filterFor: comp.hooks.filterFor,
    shake: (project.grade?.film?.weave || 0) > 0 ? (t: number) => weaveOffset(t, project.grade!.film!.weave) : undefined,
    post: bindPost(project, comp, getSource, W, H),
  };
}

// ─── Template photo slots ─────────────────────────────────────
/** A media item of this project by id (timeline clips first, then every segment's media). */
export function findMedia(project: Project, id: string): MediaItem | null {
  for (const c of project.clips) if (c.media.id === id) return c.media;
  for (const sg of project.segments) for (const m of sg.matchedMedia) if (m.id === id) return m;
  return null;
}

/** Every image in the project the user can put into a template slot (deduplicated, in timeline order). */
export function projectImages(project: Project): MediaItem[] {
  const seen = new Set<string>(), out: MediaItem[] = [];
  const add = (m: MediaItem) => { if (m.kind === 'image' && !seen.has(m.id)) { seen.add(m.id); out.push(m); } };
  project.clips.forEach((c) => add(c.media));
  project.segments.forEach((sg) => sg.matchedMedia.forEach(add));
  return out;
}

/**
 * Source ids for a template's photo slots: the picked image ('blob:…' or a
 * media id) or, when a slot is automatic, the n-th distinct clip starting at
 * the one under the template. Empty array for templates without slots.
 */
export function templateSlotIds(project: Project, inst: TemplateInstance): string[] {
  const n = templateDef(inst.templateId)?.photos || 0;
  if (!n) return [];
  const clips = project.clips;
  const ci = Math.max(0, clips.findIndex((c) => inst.start >= c.start && inst.start < c.start + c.duration));
  const auto: string[] = [];
  for (let k = ci; k < clips.length && auto.length < n; k++) if (!auto.includes(clips[k].media.id)) auto.push(clips[k].media.id);
  for (let k = ci - 1; k >= 0 && auto.length < n; k--) if (!auto.includes(clips[k].media.id)) auto.push(clips[k].media.id);
  return Array.from({ length: n }, (_, i) => inst.images?.[i] || auto[i] || auto[i % Math.max(1, auto.length)] || '');
}

/** What a template draws from: the clip under its start, the next distinct clip, and its photo slots. */
export function templateSources(project: Project, t: TemplateInstance): { c0: string | null; c1: string | null; slots: string[] } {
  const clips = project.clips;
  const ci = clips.findIndex((c) => t.start >= c.start && t.start < c.start + c.duration);
  const c0 = ci >= 0 ? clips[ci].media.id : null;
  let c1: string | null = null;
  if (ci >= 0) for (let k = ci + 1; k < clips.length; k++) if (clips[k].media.id !== c0) { c1 = clips[k].media.id; break; }
  return { c0, c1, slots: templateSlotIds(project, t) };
}

/** Photo-slot ids used by templates that overlap [from, to] (all when no range). */
export function templatePhotoIds(project: Project, from = -Infinity, to = Infinity): string[] {
  const ids = new Set<string>();
  for (const t of project.templateInstances || []) {
    if (t.start > to || t.start + t.duration < from) continue;
    for (const id of templateSlotIds(project, t)) if (id) ids.add(id);
  }
  return [...ids];
}
