// Builds the v2 render hooks (auto motion, punch-ins, grade, grain, vignette,
// templates, captions) + the SFX event list from a project. Both the live
// monitor and the MP4 exporter call this, so preview == export.
import { CaptionStyleDef, Clip, ClipTransition, Project } from '../types';
import { TimelineRenderCtx, DrawSource } from './render';
import { motionTransform, DEFAULT_AUTO_ANIM, DEFAULT_GRADE, drawGrain, drawGradeTints, drawVignette, gradeFilter, kenBurnsPlan, kenBurnsTransform, meanLuminance, punchScale } from './fx';
import { buildCaptionLines, CapLine, drawCaptions, resolveCaptionStyle } from './captions';
import { drawTemplate } from './templates';
import { TimeRemap, SfxEvent, DEFAULT_AUDIO_MIX } from './audiomix';
import { transitionDefaultDuration } from './transitions';
import { drawFilmFx, drawFilmFrame, hasFilm, weaveOffset } from './filmfx';
import { designSounds, flavorForPack, SoundFlavor } from './sounddesign';

export interface ComposeResult {
  transitions: Record<string, ClipTransition>;
  hooks: Pick<TimelineRenderCtx, 'motion' | 'punch' | 'filterFor'>;
  captionLines: CapLine[];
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

export function effectiveTransitions(project: Project): Record<string, ClipTransition> {
  const user = project.transitions || {};
  const aa = { ...DEFAULT_AUTO_ANIM, ...(project.autoAnimation || {}) };
  if (!aa.enabled || aa.transition === 'none') return user;
  const out: Record<string, ClipTransition> = { ...user };
  const set = aa.transition === 'auto'
    ? (aa.transitionSet?.length ? aa.transitionSet : AUTO_SETS[aa.style || 'documentary'] || ['dissolve'])
    : [KIND_TO_ID[aa.transition] || 'dissolve'];
  const clips = project.clips;
  let k = 0;
  for (let i = 1; i < clips.length; i++) {
    const c = clips[i];
    if (out[c.media.id]) continue;
    if (c.media.id === clips[i - 1].media.id) continue; // same image extended — no transition
    const id = set[k++ % set.length];
    const d = Math.min(aa.transitionDuration || transitionDefaultDuration(id), c.duration * 0.45, clips[i - 1].duration * 0.45);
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
  const aa = { ...DEFAULT_AUTO_ANIM, ...(project.autoAnimation || {}) };
  const grade = { ...DEFAULT_GRADE, ...(project.grade || {}) };
  const mix = { ...DEFAULT_AUDIO_MIX, ...(project.audioMix || {}), sfx: { ...DEFAULT_AUDIO_MIX.sfx, ...(project.audioMix?.sfx || {}) } };
  const capSet = project.captions;
  const captionStyle = resolveCaptionStyle(capSet, captionPresets);
  const captionLines = buildCaptionLines(project.transcript || [], project.segments || [], captionStyle.maxWords, capSet);
  const templates = [...(project.templateInstances || [])].sort((a, b) => a.start - b.start);
  const total = Math.max(project.audioDuration || 0, clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0));
  const remap = new TimeRemap(total, project.silence?.enabled ? project.silence.cuts : []);

  const kwTimes = keywordTimes(captionLines);
  const punchTimes = aa.enabled && aa.punchIn ? kwTimes : [];

  // Ken Burns plan keyed by clip index (never same move twice in a row).
  const plan = aa.enabled && aa.kenBurns ? kenBurnsPlan(clips.length, (project.id || 'x').length * 13 + clips.length) : [];

  const hooks: ComposeResult['hooks'] = {};
  if (plan.length) {
    const ms = aa.motionStyle || 'documentary';
    hooks.motion = ms === 'documentary'
      ? (c, idx, localT) => kenBurnsTransform(plan[idx] ?? 0, localT, c.duration, aa.kenBurnsAmount)
      : (c, idx, localT) => motionTransform(ms, plan[idx] ?? 0, idx, localT, c.duration, aa.kenBurnsAmount);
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
    sfx.push(...designSounds({ clips, transitions: effTrans, templates, keywordTimes: kwTimes, flavor: (mix.sfx.flavor as SoundFlavor) || flavorForPack(aa.pack) }));
  } else {
  if (mix.sfx.whoosh) for (let i = 1; i < clips.length; i++) if (clips[i].segmentIndex !== clips[i - 1].segmentIndex && clips[i].media.id !== clips[i - 1].media.id) sfx.push({ time: clips[i].start, kind: mix.sfx.onCut || 'whoosh' });
  if (mix.sfx.reveal) for (const t of templates) sfx.push({ time: t.start, kind: mix.sfx.onTemplate || 'reveal' });
  if (mix.sfx.click) for (const t of kwTimes) sfx.push({ time: t, kind: mix.sfx.onKeyword || 'click' });
  }
  for (const e of mix.sfxEvents || []) sfx.push({ time: e.time, kind: e.kind });
  sfx.sort((a, b) => a.time - b.time);

  return {
    transitions: effTrans,
    hooks,
    captionLines,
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
  return (ctx, time, clip, idx) => {
    const preset = clip ? (grade.perClip?.[clip.media.id] || grade.preset) : grade.preset;
    if (preset !== 'none') drawGradeTints(ctx, preset, grade.intensity ?? 1, W, H);
    if (film) drawFilmFx(ctx, time, W, H, film);
    if (grade.vignette) drawVignette(ctx, grade.vignetteStrength, W, H);
    if (grade.grain) drawGrain(ctx, time, grade.grainStrength, W, H);
    if (film) drawFilmFrame(ctx, time, W, H, film);
    for (const t of templates) {
      if (time < t.start) break;
      if (time >= t.start + t.duration) continue;
      // sources: the clip under the template's start and the next distinct one
      const ci = clips.findIndex((c) => t.start >= c.start && t.start < c.start + c.duration);
      const c0 = clips[ci >= 0 ? ci : Math.max(0, idx)];
      let c1: Clip | undefined;
      for (let k = (ci >= 0 ? ci : idx) + 1; k < clips.length; k++) if (clips[k].media.id !== c0?.media.id) { c1 = clips[k]; break; }
      drawTemplate(ctx, t, time, W, H, c0 ? getSource(c0.media.id) : null, c1 ? getSource(c1.media.id) : null);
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
