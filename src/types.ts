export type ProjectMode = 'native' | 'fallback';

export interface AudioPart {
  id: string;
  name: string;
  /** native mode: handle stored in db handles store */
  handleId?: string;
  /** fallback mode: blob stored in db blobs store */
  blobId?: string;
  size: number;
}

export interface FolderRefs {
  imagesHandleId?: string;
  imagesBlobIds?: string[];
  videosHandleId?: string;
  videosBlobIds?: string[];
  audioParts: AudioPart[];
  mode: ProjectMode;
}

export interface MediaItem {
  id: string;
  kind: 'image' | 'video' | 'audio';
  name: string;
  /** segment number this belongs to (1-based), 0 = audio */
  segment: number;
  /** sub-index for multiple media per segment */
  subIndex: number;
  /** native: relative path from folder root (may include subfolders "a/1.jpg"); fallback: blob id */
  handlePath?: string;
  /** which picked folder the file lives in (native mode); absent = by kind (older projects) */
  folder?: 'images' | 'videos';
  /** the file name has no segment number → placed by name order into empty segments */
  unnumbered?: boolean;
  blobId?: string;
  size: number;
  /** video duration in seconds */
  duration?: number;
  width?: number;
  height?: number;
  /** cached object URL for preview */
  objectUrl?: string;
  /** Set when the visual was generated in-app (optional text-card fallback). */
  generated?: GeneratedVisual;
  /** Free stock media: where it came from + licence (for attribution). */
  source?: MediaSource;
}

export interface MediaSource {
  /** 'Pexels' | 'Pixabay' | 'Wikimedia Commons' | 'Openverse' */
  provider: string;
  license: string;
  /** page the media came from (attribution link) */
  url: string;
  author?: string;
  /** the search query used */
  query?: string;
  /** direct file url (skipped on Re-fetch) */
  fileUrl?: string;
}

/** An in-app generated visual (no stock sites, no licences). */
export interface GeneratedVisual {
  /** design id from lib/visuals.ts */
  design: string;
  keywords: string[];
  /** variation seed so Regenerate gives a different look */
  seed: number;
}

export interface Segment {
  id: string;
  index: number;
  text: string;
  startTime: number;
  endTime: number;
  /** confidence of alignment 0-1 */
  confidence: number;
  lowConfidence: boolean;
  matchedMedia: MediaItem[];
  hasVideo: boolean;
  hasImages: boolean;
  hasMedia: boolean;
}

export interface Clip {
  id: string;
  segmentIndex: number;
  media: MediaItem;
  /** timeline position in seconds */
  start: number;
  duration: number;
  /** source trim start for videos (seconds) */
  sourceTrimStart: number;
  isImage: boolean;
  /** true if this clip is extending to cover a missing-media segment */
  coveringMissing: boolean;
}

export interface TranscriptWord {
  word: string;
  start: number;
  end: number;
}

export interface PipelineStep {
  key: string;
  label: string;
  status: 'pending' | 'running' | 'done' | 'error';
  progress: number;
  message?: string;
}

// ─── Animations (standalone, built-in — no CapCut needed) ────────

export type AnimCategory = 'in' | 'out' | 'combo';

/** A built-in animation definition (the catalog entry). */
export interface AnimationDef {
  /** stable id, e.g. 'zoom-in' */
  id: string;
  /** human label, e.g. 'Zoom In' */
  name: string;
  category: AnimCategory;
  /** filter tags: 'Trending' | 'Basic' | 'Light' | 'Glitch' | 'Mask' | 'Camera' … */
  tags: string[];
  /** default animation length in seconds */
  defaultDuration: number;
}

/** A single animation assignment (one slot: in, out, or combo). */
export interface ClipAnim {
  /** references an AnimationDef.id */
  animId: string;
  /** how long the animation runs, in seconds */
  duration: number;
  /** when true the animation spans the clip's full duration (duration ignored) */
  fullDuration: boolean;
  /** playback speed multiplier (1 = default, >1 faster, <1 slower) */
  speed?: number;
}

/** Per-clip animation config. `combo` (if set) replaces in+out. */
export interface ClipAnimationConfig {
  in?: ClipAnim;
  out?: ClipAnim;
  combo?: ClipAnim;
}

/** A transition that plays at the START of a clip, blending it with the previous one. */
export interface ClipTransition {
  /** references a TransitionDef.id */
  transId: string;
  /** length of the transition in seconds */
  duration: number;
}

export type ResolutionPreset = '480p' | '720p' | '1080p' | '2k';
export type AspectRatio = '16:9' | '9:16' | '1:1' | '4:3';
/** How each image fills the frame. */
export type ImageFit = 'cover' | 'contain' | 'fill';

export interface VideoExportSettings {
  resolution: ResolutionPreset;
  fps: 30 | 60;
  aspectRatio: AspectRatio;
  imageFit: ImageFit;
  /** Voiceover volume multiplier (1 = original). Quality-preserving gain. */
  audioVolume?: number;
  /**
   * Encoder trade-off (same resolution, frame rate and every frame in all three):
   * 'fast' = quickest encoder settings, 'balanced' = default,
   * 'quality' = slower encoder settings and a higher bitrate ceiling.
   */
  mode?: ExportMode;
}

export type ExportMode = 'fast' | 'balanced' | 'quality';

// ─── v2: captions, templates, colour, auto animation, audio mix ──

export type CaptionPosition = 'bottom' | 'center' | 'top';

export interface CaptionStyleDef {
  id: string;
  name: string;
  font: string;
  /** font size as a fraction of the frame's short side */
  size: number;
  weight: number;
  color: string;
  /** colour of the active / highlighted word */
  highlight: string;
  stroke: string;
  strokeWidth: number;
  bg: 'none' | 'box' | 'pill' | 'word';
  bgColor: string;
  position: CaptionPosition;
  uppercase: boolean;
  maxWords: number;
  anim: 'none' | 'karaoke' | 'pop' | 'bounce' | 'fade' | 'typewriter' | 'glitch' | 'ticker' | 'word-pop';
  shadow: boolean;
  shadow3d?: boolean;
  glow?: boolean;
  gradient?: [string, string];
  keywordColor?: string;
  emoji?: boolean;
  letterbox?: boolean;
  italic?: boolean;
  rtl?: boolean;
  /** keyword callouts: only the key word (or number + word) of each sentence pops up, not running subtitles */
  callout?: boolean;
}

export interface CaptionSettings {
  enabled: boolean;
  styleId: string;
  /** caption lines the user deleted (line start times, seconds) */
  hiddenLines?: number[];
  /** full custom style (used when styleId === 'custom') */
  custom?: CaptionStyleDef;
  /** overrides applied on top of the chosen preset */
  overrides?: Partial<CaptionStyleDef>;
  /** user edits to individual caption lines, keyed by line index */
  edits?: Record<number, string>;
  /** non-destructive find & replace applied to every caption */
  replacements?: { find: string; replace: string }[];
  /** whether animations run (off = static captions) */
  animate?: boolean;
}

export type Easing = 'linear' | 'easeOut' | 'easeInOut' | 'back';

export interface TemplateInstance {
  id: string;
  templateId: string;
  /** timeline start (seconds, source time) */
  start: number;
  duration: number;
  texts: Record<string, string>;
  easing: Easing;
  /** animation speed multiplier */
  speed: number;
  /** placed automatically by a video template style (replaced when another style is applied) */
  auto?: boolean;
  /** sound for this template: 'auto' (matching, default), 'none', or a sound id */
  sfx?: string;
  /** images for the photo slots: a media id from the project, or 'blob:<id>' for an uploaded picture; '' = automatic */
  images?: string[];
  /** template look id (colours + fonts); empty = the project's template look */
  look?: string;
  /** entrance / exit animation id; empty = the project's template animation */
  anim?: string;
  /** placed by "Auto-detect important moments" (kind of moment) */
  detected?: string;
  /** instances added together from one "My template" share this id */
  group?: string;
}

/** One layer of a user-made template (a template placed at an offset). */
export interface MyTemplateLayer {
  templateId: string;
  offset: number;
  duration: number;
  texts: Record<string, string>;
  look?: string;
  anim?: string;
  speed: number;
  easing: Easing;
  sfx?: string;
  /** only uploaded pictures ('blob:…') travel between projects */
  images?: string[];
}

/** A user-made template: several templates combined, saved for every project. */
export interface MyTemplate {
  id: string;
  name: string;
  createdAt: number;
  layers: MyTemplateLayer[];
}

export type GradePresetId = 'none' | 'teal-orange' | 'explorer' | 'vintage-film' | 'dark-moody' | 'golden-hour' | 'bw-archive' | 'sepia-1900' | 'cold-archive' | 'faded-70s';

export interface GradeSettings {
  preset: GradePresetId;
  /** per-clip override keyed by media id */
  perClip?: Record<string, GradePresetId>;
  /** adapt exposure per clip from its brightness */
  adaptive: boolean;
  grain: boolean;
  grainStrength: number;
  vignette: boolean;
  vignetteStrength: number;
  /** 0–1 overall strength of the grade */
  intensity: number;
  /** film / camera effects (documentary styles) */
  film?: FilmFx;
}

/** Whole-frame film & camera effects. Each amount is 0 (off) – 1 (max). */
export interface FilmFx {
  scratches: number;
  dust: number;
  flicker: number;
  /** projector gate weave (frame jitter) */
  weave: number;
  lightLeak: number;
  /** VHS tape: scanlines, colour bleed, tracking noise */
  vhs: number;
  /** cinematic black bars */
  letterbox: number;
  frame: 'none' | 'film' | 'polaroid' | 'tv' | 'rounded';
  stamp: 'none' | 'vhs-date' | 'cctv' | 'rec' | 'archive';
  /** text used by the stamp (date, camera name, archive ref) */
  stampText?: string;
  /** soft dreamy bloom */
  glow: number;
  /** burnt / faded edges */
  burn: number;
}

export type AutoTransitionKind = 'auto' | 'crossfade' | 'zoom-cut' | 'film-burn' | 'slide' | 'none';

export interface AutoAnimationSettings {
  enabled: boolean;
  kenBurns: boolean;
  /** strength of the Ken Burns move 0.02–0.25 */
  kenBurnsAmount: number;
  punchIn: boolean;
  transition: AutoTransitionKind;
  transitionDuration: number;
  /** style family picked from the template choice; drives 'auto' transitions */
  style?: 'documentary' | 'true-crime' | 'ai-story' | 'energetic';
  /** camera-motion engine used for every clip (default: documentary Ken Burns) */
  motionStyle?: MotionStyleId;
  /** video template style (animation pack) last applied */
  pack?: string;
  /** transitions cycled when transition === 'auto' (set by a video template style) */
  transitionSet?: string[];
  /** camera moves for the images (10 per video style), mixed without a visible pattern; empty = motionStyle only */
  motionSet?: MotionStyleId[];
  /**
   * When transitions happen. 'documentary': straight cuts, a soft dissolve where
   * the narrator pauses between sentences, a dip to black at a new chapter or a
   * long pause. 'every-cut': a transition on every image change.
   * Empty = chosen from the style's transitions.
   */
  pacing?: 'documentary' | 'every-cut' | 'hard-cut';
  /**
   * Shot rhythm (seconds). A long image is shown as several shots of about
   * this length — a hard cut to a new framing (wide / close on another part)
   * with its own camera move. Timing of images never changes. 0/empty = off.
   */
  shotLength?: number;
  /** transition used at a chapter / very long pause (default: dip to black) */
  chapterTransition?: string;
  /**
   * How busy the edit feels, on top of the chosen style (default 'professional'
   * = the style exactly as designed). Changes camera-move strength, shot
   * rhythm, punch-ins and transition length; never timing or content.
   */
  intensity?: EditIntensity;
}

export type EditIntensity = 'minimal' | 'professional' | 'dynamic' | 'high-retention' | 'cinematic';

export type MotionStyleId = 'documentary' | 'storytelling' | 'cinematic' | 'viral' | 'handheld' | 'slideshow' | 'news' | 'dreamy' | 'trailer' | 'explainer'
  | 'velocity' | 'beat-pulse' | 'parallax' | 'orbit' | 'tilt-up' | 'tilt-down' | 'snap-zoom' | 'diagonal-drift' | 'vertigo'
  | 'elastic' | 'impact-shake' | 'slow-reveal' | 'spiral' | 'push-pull' | 'float-up' | 'whip-settle';

export interface AudioMixSettings {
  /** voice gain multiplier (mirrors videoExport.audioVolume) */
  voiceVolume: number;
  musicBlobId?: string;
  musicName?: string;
  musicVolume: number;
  duck: boolean;
  /** 0–1 how much the music dips under the voice */
  duckStrength: number;
  sfx: {
    whoosh: boolean; reveal: boolean; click: boolean; volume: number;
    /** which built-in sound plays on segment cuts / template reveals / keyword pops */
    onCut?: string; onTemplate?: string; onKeyword?: string;
    /** auto sound design: matching sounds for every transition, template beat and keyword */
    smart?: boolean;
    /** sound flavour for auto sound design (lib/sounddesign.ts) */
    flavor?: string;
    /** auto sound design: a sound on EVERY image change, also plain cuts (default on) */
    everyCut?: boolean;
    /** keyword pops from your captions: off / some (≥4 s apart) / many (≥1.5 s apart) */
    keywordDensity?: 'off' | 'some' | 'many';
    /** sounds when template text and keywords appear (default on) */
    templateText?: boolean;
    /** automatic sounds the user deleted (times, seconds) */
    muted?: number[];
  };
  /** SFX placed by hand on the SFX track (source seconds) */
  sfxEvents?: { id: string; time: number; kind: string }[];
  /** gentle hum/rumble clean on the voice */
  noiseClean: boolean;
  /**
   * Loudness normalisation: the whole mix is turned up or down (one fixed gain)
   * so the voice measures −14 LUFS (ITU-R BS.1770), YouTube's playback level.
   * Volume only — nothing else about the sound changes. Default off.
   */
  loudness?: boolean;
}

export interface SilenceSettings {
  enabled: boolean;
  thresholdDb: number;
  minGap: number;
  /** removed ranges in source seconds */
  cuts: { start: number; end: number }[];
}

/** What a media-folder scan found — shown to the user so nothing is skipped silently. */
export interface ScanReport {
  at: number;
  images: number;
  videos: number;
  /** media files whose names don't contain a usable segment number */
  unnumbered: string[];
  /** files without a number that were used in name order (1st → first empty segment …) */
  ordered?: string[];
  /** files that aren't supported images/videos (e.g. .heic, .txt) */
  unsupported: string[];
  /** numbered files with no matching segment (e.g. 45.jpg when the script has 40 segments) */
  noSegment: string[];
  /** folders we couldn't read (permission not granted) */
  denied: string[];
  /** files converted to a usable format on import (HEIC, TIFF, AVI, MKV, HEVC…) */
  converted?: string[];
  /** files whose conversion failed */
  convertFailed?: string[];
}

export interface Recipe {
  id: string;
  name: string;
  createdAt: number;
  captions?: CaptionSettings;
  grade?: GradeSettings;
  autoAnimation?: AutoAnimationSettings;
  audioMix?: AudioMixSettings;
  silence?: Omit<SilenceSettings, 'cuts'>;
  videoExport?: VideoExportSettings;
  templateStyle?: AutoAnimationSettings['style'];
  /** look + animation used by every template that has no own choice */
  templateLook?: { look?: string; anim?: string; locked?: boolean };
  docStyle?: string;
}

export interface Project {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  folders: FolderRefs;
  segments: Segment[];
  clips: Clip[];
  audioDuration: number;
  /** duration of each audio part in order (seconds) */
  audioPartDurations: number[];
  transcript: TranscriptWord[];
  pipelineSteps: PipelineStep[];
  processed: boolean;
  /** CapCut export settings */
  capcutUsername?: string;
  capcutDraftsPath?: string;
  /** Per-clip animation assignments, keyed by media id (stable across retime). */
  clipAnimations?: Record<string, ClipAnimationConfig>;
  /** Per-clip transitions (plays at the clip's start), keyed by media id. */
  transitions?: Record<string, ClipTransition>;
  /** Standalone MP4 export settings. */
  videoExport?: VideoExportSettings;
  // ─── v2 ───
  captions?: CaptionSettings;
  templateInstances?: TemplateInstance[];
  /** look + animation used by every template that has no own choice (locked = user picked it, styles keep it) */
  templateLook?: { look?: string; anim?: string; locked?: boolean };
  grade?: GradeSettings;
  autoAnimation?: AutoAnimationSettings;
  audioMix?: AudioMixSettings;
  silence?: SilenceSettings;
  /** the documentary style last applied (id from lib/docstyles.ts) */
  docStyle?: string;
  /** true when the project was built from audio only (media fetched automatically) */
  autoMedia?: boolean;
}

export interface ProjectMeta {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  audioDuration: number;
  segmentCount: number;
  hasWarnings: boolean;
  size: number;
}

export interface CapCutTemplate {
  id: string;
  name: string;
  importedAt: number;
  /** raw draft_content.json object */
  draftContent: any;
  /** raw draft_meta_info.json object */
  draftMeta: any;
  /** additional cloned files (draft_settings, draft_virtual_store.json, etc.) */
  extraFiles: { name: string; content: string }[];
  /** Full folder tree of the imported template (relative paths), so modern
   *  CapCut drafts (Timelines/<UUID>/…) can be replicated exactly on export. */
  templateFiles?: { path: string; content: string; base64?: boolean }[];
  /** detected drafts root path from the template's draft_meta_info.json */
  detectedDraftsRoot: string;
  /** path style: '/' or '\\' */
  pathSeparator: string;
}

export interface AppSettings {
  draftsRootPath: string;
  username: string;
  /** 'online' uses Groq's cloud Whisper (fast, needs a free API key); 'offline' runs on-device. */
  transcriptionMode?: 'online' | 'offline';
  /** Groq API key for online transcription (stored locally only). */
  groqApiKey?: string;
  /** Shift all image/segment start times earlier by this many seconds. Increase
   *  if images change too late; negative moves them later. Default 0. */
  imageOffsetSec?: number;
  /** Ids of animations the user has starred as favorites. */
  favoriteAnimations?: string[];
  /** Remembered speed per animation id, so it carries into new projects. */
  animationSpeeds?: Record<string, number>;
  /** Remembered duration per transition id, so it carries into new projects. */
  transitionDurations?: Record<string, number>;
  /** Folder where exported MP4s are saved (desktop app), remembered across projects. */
  exportFolder?: string;
  /** Saved full-setup recipes. */
  recipes?: Recipe[];
  /** Saved custom caption styles. */
  captionPresets?: CaptionStyleDef[];
  /** Free stock media API keys (stored only on this PC). */
  pexelsKey?: string;
  pixabayKey?: string;
  /** Audio-only: make a simple text card when no stock image is found (off = leave empty). */
  textCardFallback?: boolean;
  /** UI label language. */
  uiLang?: 'en' | 'ur';
  /** templates the user combined and saved (Template tab → My templates) */
  myTemplates?: MyTemplate[];
  /** H.264 encoder for export: auto (measured on this PC), hardware (graphics chip), software */
  exportEncoder?: 'auto' | 'hardware' | 'software';
  /** set when the hardware encoder dropped frames once; auto then uses software */
  hwEncoderDropsFrames?: boolean;
}
