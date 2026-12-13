// One-click documentary styles. Each style is a complete "look" for every
// image AND video in the project: colour grade + film/camera effects + frame
// + motion + transitions (+ a matching caption style). Applying a style only
// changes look settings — never segments, timing or media.
import { AutoAnimationSettings, FilmFx, GradePresetId, GradeSettings, Project } from '../types';
import { DEFAULT_AUTO_ANIM, DEFAULT_GRADE } from './fx';
import { NO_FILM } from './filmfx';

export interface DocStyle {
  id: string;
  name: string;
  desc: string;
  group: 'Archive' | 'True Crime' | 'Cinematic' | 'Retro' | 'Clean';
  grade: GradePresetId;
  intensity: number;
  grain: number;      // 0 = off
  vignette: number;   // 0 = off
  film: Partial<FilmFx>;
  motion: Partial<AutoAnimationSettings>;
  caption: string;
}

const S = (s: DocStyle) => s;

export const DOC_STYLES: DocStyle[] = [
  // ── Archive ──
  S({ id: 'archive-1900', name: '1900s Silent Film', group: 'Archive', desc: 'Sepia, heavy grain, scratches, dust, projector flicker & weave',
    grade: 'sepia-1900', intensity: 1, grain: 0.7, vignette: 0.6, film: { scratches: 0.8, dust: 0.8, flicker: 0.8, weave: 0.9, burn: 0.35 },
    motion: { kenBurns: true, kenBurnsAmount: 0.06, punchIn: false, transition: 'crossfade', transitionDuration: 0.6, style: 'documentary' }, caption: 'doc-serif' }),
  S({ id: 'newsreel-ww2', name: 'WWII Newsreel', group: 'Archive', desc: 'Black & white, film frame, scratches, gentle flicker',
    grade: 'bw-archive', intensity: 1, grain: 0.6, vignette: 0.5, film: { scratches: 0.6, dust: 0.5, flicker: 0.5, weave: 0.6, frame: 'film' },
    motion: { kenBurns: true, kenBurnsAmount: 0.08, punchIn: false, transition: 'crossfade', transitionDuration: 0.4, style: 'documentary' }, caption: 'typewriter' }),
  S({ id: 'national-archive', name: 'National Archives', group: 'Archive', desc: 'Cold desaturated archive with “ARCHIVE FOOTAGE” stamp',
    grade: 'cold-archive', intensity: 0.9, grain: 0.45, vignette: 0.4, film: { dust: 0.4, scratches: 0.3, stamp: 'archive', stampText: 'NATIONAL ARCHIVES · REF 1944/07' },
    motion: { kenBurns: true, kenBurnsAmount: 0.07, punchIn: false, transition: 'crossfade', transitionDuration: 0.5, style: 'documentary' }, caption: 'doc-serif' }),
  S({ id: 'old-photo-album', name: 'Old Photo Album', group: 'Archive', desc: 'Faded sepia prints, polaroid frame, burnt edges',
    grade: 'sepia-1900', intensity: 0.7, grain: 0.35, vignette: 0.3, film: { frame: 'polaroid', burn: 0.4, dust: 0.3 },
    motion: { kenBurns: true, kenBurnsAmount: 0.09, punchIn: false, transition: 'crossfade', transitionDuration: 0.7, style: 'documentary' }, caption: 'doc-serif' }),
  S({ id: 'projector', name: 'Projector Room', group: 'Archive', desc: 'Warm projector light, flicker, light leaks',
    grade: 'vintage-film', intensity: 1, grain: 0.5, vignette: 0.7, film: { flicker: 0.6, lightLeak: 0.5, weave: 0.5, dust: 0.4 },
    motion: { kenBurns: true, kenBurnsAmount: 0.08, punchIn: false, transition: 'film-burn', transitionDuration: 0.6, style: 'documentary' }, caption: 'doc-serif' }),
  S({ id: 'damaged-film', name: 'Damaged Film', group: 'Archive', desc: 'Heavy scratches, burns and dust — lost footage feel',
    grade: 'vintage-film', intensity: 1, grain: 0.8, vignette: 0.6, film: { scratches: 1, dust: 1, flicker: 0.7, weave: 1, burn: 0.6 },
    motion: { kenBurns: true, kenBurnsAmount: 0.07, punchIn: false, transition: 'film-burn', transitionDuration: 0.5, style: 'true-crime' }, caption: 'typewriter' }),
  // ── True crime ──
  S({ id: 'true-crime', name: 'True Crime (Netflix)', group: 'True Crime', desc: 'Dark moody grade, letterbox, film burns, karaoke captions',
    grade: 'dark-moody', intensity: 1, grain: 0.35, vignette: 0.55, film: { letterbox: 0.8 },
    motion: { kenBurns: true, kenBurnsAmount: 0.1, punchIn: true, transition: 'film-burn', transitionDuration: 0.5, style: 'true-crime' }, caption: 'karaoke' }),
  S({ id: 'cctv', name: 'CCTV Footage', group: 'True Crime', desc: 'Surveillance cam: cold tint, scanlines, CAM / REC stamp',
    grade: 'cold-archive', intensity: 1, grain: 0.6, vignette: 0.3, film: { vhs: 0.5, stamp: 'cctv', stampText: 'CAM 03  LOBBY' },
    motion: { kenBurns: true, kenBurnsAmount: 0.04, punchIn: false, transition: 'none', transitionDuration: 0.3, style: 'true-crime' }, caption: 'minimal' }),
  S({ id: 'evidence', name: 'Evidence Files', group: 'True Crime', desc: 'Cold case look: desaturated, typewriter captions, archive stamp',
    grade: 'cold-archive', intensity: 0.8, grain: 0.4, vignette: 0.5, film: { stamp: 'archive', stampText: 'CASE FILE #4471 · EVIDENCE', dust: 0.3 },
    motion: { kenBurns: true, kenBurnsAmount: 0.1, punchIn: true, transition: 'zoom-cut', transitionDuration: 0.3, style: 'true-crime' }, caption: 'typewriter' }),
  S({ id: 'horror', name: 'Horror Mystery', group: 'True Crime', desc: 'Near-black shadows, flicker, heavy vignette, glitch hits',
    grade: 'dark-moody', intensity: 1, grain: 0.55, vignette: 0.9, film: { flicker: 0.7, scratches: 0.3, weave: 0.3 },
    motion: { kenBurns: true, kenBurnsAmount: 0.12, punchIn: true, transition: 'auto', transitionDuration: 0.4, style: 'true-crime' }, caption: 'glitch' }),
  S({ id: 'film-noir', name: 'Film Noir', group: 'True Crime', desc: 'High-contrast black & white, deep vignette, letterbox',
    grade: 'bw-archive', intensity: 1, grain: 0.45, vignette: 0.85, film: { letterbox: 0.6, flicker: 0.2 },
    motion: { kenBurns: true, kenBurnsAmount: 0.08, punchIn: false, transition: 'crossfade', transitionDuration: 0.6, style: 'documentary' }, caption: 'letterbox' }),
  // ── Cinematic ──
  S({ id: 'history-channel', name: 'History Channel', group: 'Cinematic', desc: 'Golden warm grade, light leaks, slow Ken Burns',
    grade: 'golden-hour', intensity: 0.85, grain: 0.25, vignette: 0.45, film: { lightLeak: 0.35 },
    motion: { kenBurns: true, kenBurnsAmount: 0.1, punchIn: false, transition: 'crossfade', transitionDuration: 0.7, style: 'documentary' }, caption: 'doc-serif' }),
  S({ id: 'cinematic-epic', name: 'Cinematic Epic', group: 'Cinematic', desc: 'Teal & orange, letterbox, zoom cuts',
    grade: 'teal-orange', intensity: 1, grain: 0.2, vignette: 0.4, film: { letterbox: 1 },
    motion: { kenBurns: true, kenBurnsAmount: 0.14, punchIn: true, transition: 'zoom-cut', transitionDuration: 0.35, style: 'energetic' }, caption: 'letterbox' }),
  S({ id: 'explorer-doc', name: 'Explorer Documentary', group: 'Cinematic', desc: 'Teal shadows, amber highlights, deep blacks, vignette, light grain — modern YouTube documentary',
    grade: 'explorer', intensity: 0.85, grain: 0.14, vignette: 0.5, film: {},
    motion: { kenBurns: true, kenBurnsAmount: 0.09, punchIn: false, transition: 'auto', transitionDuration: 0.5, style: 'documentary' }, caption: 'callout' }),
  S({ id: 'history-desk', name: 'History Desk', group: 'Archive', desc: 'Cold slate grade, crushed blacks, heavy grain, dust and a dark vignette — history video essays',
    grade: 'cold-archive', intensity: 0.8, grain: 0.32, vignette: 0.6, film: { dust: 0.25, flicker: 0.05 },
    motion: { kenBurns: true, kenBurnsAmount: 0.09, punchIn: false, transition: 'auto', transitionDuration: 0.5, style: 'documentary' }, caption: 'callout-red' }),
  S({ id: 'nat-geo', name: 'Nature Documentary', group: 'Cinematic', desc: 'Clean rich colour, gentle motion, crossfades',
    grade: 'teal-orange', intensity: 0.45, grain: 0, vignette: 0.25, film: {},
    motion: { kenBurns: true, kenBurnsAmount: 0.08, punchIn: false, transition: 'crossfade', transitionDuration: 0.8, style: 'documentary' }, caption: 'minimal' }),
  S({ id: 'dreamy-ai', name: 'Dreamy AI Story', group: 'Cinematic', desc: 'Soft glow, light leaks, floaty motion',
    grade: 'faded-70s', intensity: 0.6, grain: 0.15, vignette: 0.35, film: { glow: 0.7, lightLeak: 0.4 },
    motion: { kenBurns: true, kenBurnsAmount: 0.12, punchIn: false, transition: 'crossfade', transitionDuration: 0.8, style: 'ai-story' }, caption: 'word-pop' }),
  // ── Retro ──
  S({ id: 'vhs-90s', name: 'VHS 90s Tape', group: 'Retro', desc: 'Scanlines, tracking noise, PLAY ▶ + date stamp',
    grade: 'faded-70s', intensity: 0.9, grain: 0.3, vignette: 0.3, film: { vhs: 0.9, stamp: 'vhs-date', stampText: 'JUN 14 1994', frame: 'tv' },
    motion: { kenBurns: true, kenBurnsAmount: 0.06, punchIn: false, transition: 'auto', transitionDuration: 0.3, style: 'energetic' }, caption: 'classic-yellow' }),
  S({ id: 'super8', name: 'Super 8 Home Movie', group: 'Retro', desc: 'Faded warm colour, rounded frame, light leaks, flicker',
    grade: 'faded-70s', intensity: 1, grain: 0.6, vignette: 0.5, film: { frame: 'rounded', lightLeak: 0.5, flicker: 0.5, weave: 0.6, dust: 0.4 },
    motion: { kenBurns: true, kenBurnsAmount: 0.08, punchIn: false, transition: 'film-burn', transitionDuration: 0.5, style: 'documentary' }, caption: 'minimal' }),
  S({ id: 'camcorder', name: 'Camcorder REC', group: 'Retro', desc: 'Viewfinder corners, REC dot and timecode',
    grade: 'none', intensity: 1, grain: 0.3, vignette: 0.2, film: { stamp: 'rec', stampText: 'HD 1080', vhs: 0.25 },
    motion: { kenBurns: true, kenBurnsAmount: 0.06, punchIn: false, transition: 'none', transitionDuration: 0.3, style: 'energetic' }, caption: 'bounce' }),
  S({ id: 'old-tv', name: 'Old TV Broadcast', group: 'Retro', desc: 'Curved TV frame, scanlines, cold faded colour',
    grade: 'cold-archive', intensity: 0.7, grain: 0.4, vignette: 0, film: { frame: 'tv', vhs: 0.4, flicker: 0.3 },
    motion: { kenBurns: true, kenBurnsAmount: 0.05, punchIn: false, transition: 'crossfade', transitionDuration: 0.4, style: 'documentary' }, caption: 'ticker' }),
  // ── Clean ──
  S({ id: 'modern-clean', name: 'Modern Clean', group: 'Clean', desc: 'Balanced exposure, subtle motion, crossfades — no effects',
    grade: 'none', intensity: 1, grain: 0, vignette: 0, film: {},
    motion: { kenBurns: true, kenBurnsAmount: 0.07, punchIn: false, transition: 'crossfade', transitionDuration: 0.5, style: 'documentary' }, caption: 'pill' }),
  S({ id: 'youtube-explainer', name: 'YouTube Explainer', group: 'Clean', desc: 'Punchy colour, keyword punch-ins, bold captions',
    grade: 'golden-hour', intensity: 0.5, grain: 0, vignette: 0.2, film: {},
    motion: { kenBurns: true, kenBurnsAmount: 0.12, punchIn: true, transition: 'zoom-cut', transitionDuration: 0.3, style: 'energetic' }, caption: 'hormozi' }),
];

export const docStyle = (id?: string) => DOC_STYLES.find((d) => d.id === id);

export function styleGrade(d: DocStyle, prev?: GradeSettings): GradeSettings {
  return {
    ...DEFAULT_GRADE,
    perClip: prev?.perClip,
    adaptive: true,
    preset: d.grade,
    intensity: d.intensity,
    grain: d.grain > 0, grainStrength: d.grain || DEFAULT_GRADE.grainStrength,
    vignette: d.vignette > 0, vignetteStrength: d.vignette || DEFAULT_GRADE.vignetteStrength,
    film: { ...NO_FILM, ...d.film },
  };
}

/** Project updates that apply a documentary style (look only). */
export function applyDocStyle(project: Project, id: string, opts: { captions: boolean }): Partial<Project> {
  const d = docStyle(id);
  if (!d) return {};
  const up: Partial<Project> = {
    docStyle: d.id,
    grade: styleGrade(d, project.grade),
    autoAnimation: { ...DEFAULT_AUTO_ANIM, ...(project.autoAnimation || {}), ...d.motion, enabled: true },
  };
  if (opts.captions) up.captions = { ...(project.captions || { enabled: true }), enabled: project.captions?.enabled ?? true, styleId: d.caption, overrides: undefined };
  return up;
}
