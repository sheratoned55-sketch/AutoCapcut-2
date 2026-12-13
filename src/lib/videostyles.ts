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
import { detectMoments, pickMoments, momentToInstance, momentToPack, Density } from './detect';
import { DOC_PACKS, packTemplateId } from './docpacks';
import { GradePresetId } from '../types';

export interface VideoStyle {
  id: string;
  name: string;
  group?: string;
  /** sound design flavour (else derived from the id) */
  flavor?: string;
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
  /** 10 camera moves cycled image by image */
  motionSet?: MotionStyleId[];
  /** template look + animation this style gives every template */
  tplLook?: string;
  tplAnim?: string;
  /** when transitions happen (see AutoAnimationSettings.pacing) */
  pacing?: 'documentary' | 'every-cut' | 'hard-cut';
  /** shot rhythm in seconds: long images are re-framed into several shots */
  shotLength?: number;
  /** a sound on every image change (false: only on text, reveals and transitions) */
  sfxEveryCut?: boolean;
  /** place templates on the script's important moments (numbers, places, key words…) */
  detect?: Density;
  /** Documentary pack number: intro, chapters, moments and outro use that pack's own graphics */
  pack?: number;
  /** colour grade that overrides the look's grade */
  grade?: GradePresetId;
  /** transition at chapters / long pauses */
  chapterTransition?: string;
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

// ─── 200+ more: genre × editing variant ──────────────────────────
// Built from what faceless YouTube / Shorts channels use in 2026: velocity
// (speed-ramp) edits, beat-synced punch-ins, glitch & RGB hits, light leaks,
// minimal aesthetic, gritty documentary grades, photo-collage storytelling and
// bold one-word captions. Each genre has its own look, captions, story
// templates and sound flavour; each variant changes how it is cut.
interface Genre {
  key: string; name: string; group: string; look: string; motion: MotionStyleId; caption: string; flavor: string;
  transitions: string[]; inserts: string[]; extra?: Partial<VideoStyle>;
}
const GENRES: Genre[] = [
  { key: 'nature', name: 'Nature & Wildlife', group: 'Documentary', look: 'nat-geo', motion: 'documentary', caption: 'doc-serif', flavor: 'documentary', transitions: ['dissolve', 'light-leak'], inserts: ['ph-iris-reveal', 'pl-coords', 'lt-doc'], extra: { labels: 3, mapPin: true } },
  { key: 'ancient', name: 'Ancient History', group: 'History', look: 'national-archive', motion: 'documentary', caption: 'doc-serif', flavor: 'documentary', transitions: ['dissolve', 'film-burn'], inserts: ['ph-frame-gold', 'pl-date', 'ph-timeline-photos'], extra: { intro: 'title-card', timeline: true, labels: 3 } },
  { key: 'war', name: 'War & Military', group: 'History', look: 'newsreel-ww2', motion: 'cinematic', caption: 'doc-serif', flavor: 'cinematic', transitions: ['fade-black', 'flash-black', 'film-burn'], inserts: ['ph-newspaper-photo', 'pl-date', 'ph-filmstrip'], extra: { intro: 'cinematic-intro', timeline: true, mapPin: true } },
  { key: 'crime', name: 'True Crime Case', group: 'True Crime', look: 'true-crime', motion: 'handheld', caption: 'karaoke', flavor: 'true-crime', transitions: ['film-burn', 'fade-black'], inserts: ['ph-case-file', 'ph-evidence-board', 'ph-wanted'], extra: { intro: 'title-card', documentZoom: true, labels: 3 } },
  { key: 'cold-case', name: 'Cold Case Files', group: 'True Crime', look: 'evidence', motion: 'slow-reveal', caption: 'typewriter', flavor: 'true-crime', transitions: ['flash-black', 'dissolve'], inserts: ['ph-id-card', 'ph-case-file', 'no-redacted'], extra: { intro: 'typewriter', spotlight: true } },
  { key: 'mystery', name: 'Unsolved Mystery', group: 'Mystery & Horror', look: 'horror', motion: 'vertigo', caption: 'glitch', flavor: 'horror', transitions: ['fade-black', 'rgb-split'], inserts: ['ph-evidence-board', 'co-question', 'no-redacted'], extra: { intro: 'glitch', chapters: 3 } },
  { key: 'horror', name: 'Horror Story', group: 'Mystery & Horror', look: 'horror', motion: 'handheld', caption: 'glitch', flavor: 'horror', transitions: ['flash-black', 'glitch'], inserts: ['ph-tv', 'no-chat', 'ph-torn-paper'], extra: { intro: 'typewriter' } },
  { key: 'paranormal', name: 'Paranormal Footage', group: 'Mystery & Horror', look: 'cctv', motion: 'impact-shake', caption: 'typewriter', flavor: 'horror', transitions: ['rgb-split', 'shake-cut'], inserts: ['ph-tv', 'pl-time', 'co-question'], extra: { spotlight: true } },
  { key: 'ai-story', name: 'AI Story / Fairy Tale', group: 'Story', look: 'dreamy-ai', motion: 'storytelling', caption: 'fade-line', flavor: 'dreamy', transitions: ['dissolve', 'light-leak', 'circle-reveal'], inserts: ['ph-iris-reveal', 'quote-card', 'ph-hero-title'], extra: { intro: 'cinematic-intro', chapters: 3 } },
  { key: 'kids', name: 'Kids Story', group: 'Kids', look: 'modern-clean', motion: 'elastic', caption: 'bounce', flavor: 'kids', transitions: ['circle-reveal', 'heart-reveal', 'drop-in'], inserts: ['ph-polaroid-trio', 'co-pulse', 'ti-bold'], extra: { intro: 'kinetic' } },
  { key: 'moral', name: 'Moral / Life Lesson', group: 'Story', look: 'cinematic-epic', motion: 'parallax', caption: 'big-hook', flavor: 'cinematic', transitions: ['fade-black', 'light-leak'], inserts: ['quote-card', 'ti-stacked', 'ph-hero-title'], extra: { quote: true } },
  { key: 'spiritual', name: 'Spiritual & Calm', group: 'Calm & Spiritual', look: 'dreamy-ai', motion: 'float-up', caption: 'fade-line', flavor: 'calm', transitions: ['dissolve', 'light-leak'], inserts: ['quote-card', 'ti-serif', 'ph-iris-reveal'], extra: { quote: true } },
  { key: 'biography', name: 'Life Story / Biography', group: 'Documentary', look: 'old-photo-album', motion: 'documentary', caption: 'doc-serif', flavor: 'documentary', transitions: ['dissolve', 'film-burn'], inserts: ['ph-circle-profile', 'ph-timeline-photos', 'ph-frame-gold'], extra: { intro: 'title-card', timeline: true } },
  { key: 'space', name: 'Science & Space', group: 'Education', look: 'nat-geo', motion: 'orbit', caption: 'minimal', flavor: 'tech', transitions: ['zoom-through', 'dissolve'], inserts: ['ph-zoom-detail', 'lt-tech', 'co-bracket'], extra: { facts: 2 } },
  { key: 'tech', name: 'Tech & AI News', group: 'Tech', look: 'modern-clean', motion: 'parallax', caption: 'word-pop', flavor: 'tech', transitions: ['rgb-split', 'slide-left', 'zoom-in'], inserts: ['ph-laptop', 'ph-phone', 'ti-neon'], extra: { intro: 'glitch' } },
  { key: 'finance', name: 'Money & Investing', group: 'Business', look: 'youtube-explainer', motion: 'explainer', caption: 'keyword', flavor: 'explainer', transitions: ['zoom-cut', 'wipe-left'], inserts: ['co-box', 'ti-bignum', 'da-bars'], extra: { counter: true } },
  { key: 'case-study', name: 'Business Case Study', group: 'Business', look: 'modern-clean', motion: 'news', caption: 'pill', flavor: 'news', transitions: ['push-up', 'slide-left'], inserts: ['ph-magazine', 'lt-split', 'da-compare'], extra: { counter: true } },
  { key: 'news', name: 'Breaking News Story', group: 'News', look: 'modern-clean', motion: 'news', caption: 'ticker', flavor: 'news', transitions: ['slide-left', 'flash-white'], inserts: ['ph-newspaper-photo', 'pl-time', 'lt-news'], extra: { breaking: true, labels: 3 } },
  { key: 'geo', name: 'Geopolitics & Maps', group: 'News', look: 'nat-geo', motion: 'slideshow', caption: 'minimal', flavor: 'news', transitions: ['slide-left', 'zoom-through'], inserts: ['ph-map-photo', 'pl-coords', 'map-journey'], extra: { mapPin: true, labels: 4 } },
  { key: 'top10', name: 'Top 10 Countdown', group: 'Lists & Facts', look: 'youtube-explainer', motion: 'viral', caption: 'big-hook', flavor: 'hype', transitions: ['zoom-cut', 'flash-white'], inserts: [], extra: { countdown: 10, intro: 'kinetic', subscribe: true } },
  { key: 'facts', name: 'Facts & Trivia', group: 'Lists & Facts', look: 'youtube-explainer', motion: 'explainer', caption: 'word-pop', flavor: 'explainer', transitions: ['zoom-cut', 'slide-left'], inserts: ['co-question', 'fact-box', 'co-check'], extra: { facts: 3 } },
  { key: 'travel', name: 'Travel Vlog', group: 'Travel & Lifestyle', look: 'nat-geo', motion: 'whip-settle', caption: 'bounce', flavor: 'storytelling', transitions: ['whip-left', 'whip-right', 'zoom-through'], inserts: ['ph-vintage-postcard', 'pl-bar', 'ph-map-photo'], extra: { mapPin: true } },
  { key: 'food', name: 'Food & Recipe', group: 'Travel & Lifestyle', look: 'modern-clean', motion: 'push-pull', caption: 'pill', flavor: 'kids', transitions: ['circle-reveal', 'slide-left'], inserts: ['ph-collage-3', 'co-tag', 'da-checklist'] },
  { key: 'fitness', name: 'Fitness & Sports', group: 'Sports', look: 'youtube-explainer', motion: 'impact-shake', caption: 'thick-outline', flavor: 'hype', transitions: ['shake-cut', 'zoom-cut', 'whip-left'], inserts: ['ti-bignum', 'pl-time', 'da-progress'] },
  { key: 'gaming', name: 'Gaming Recap', group: 'Gaming', look: 'cinematic-epic', motion: 'beat-pulse', caption: 'glitch', flavor: 'tech', transitions: ['rgb-split', 'glitch', 'zoom-cut'], inserts: ['ti-neon', 'so-follow', 'ph-split-diagonal'], extra: { intro: 'glitch' } },
  { key: 'luxury', name: 'Luxury & Fashion', group: 'Travel & Lifestyle', look: 'modern-clean', motion: 'slow-reveal', caption: 'letterbox', flavor: 'calm', transitions: ['dissolve', 'wipe-left'], inserts: ['ph-magazine', 'ti-serif', 'ph-frame-gold'] },
  { key: 'reddit', name: 'Reddit / Story Time', group: 'Social', look: 'modern-clean', motion: 'beat-pulse', caption: 'hormozi', flavor: 'viral', transitions: ['zoom-cut', 'whip-left'], inserts: ['ph-social-post', 'no-chat', 'so-comment'], extra: { intro: 'kinetic', subscribe: true } },
  { key: 'memories', name: 'Memories & Wedding', group: 'Travel & Lifestyle', look: 'dreamy-ai', motion: 'float-up', caption: 'fade-line', flavor: 'dreamy', transitions: ['dissolve', 'light-leak', 'heart-reveal'], inserts: ['ph-polaroid-trio', 'ph-scrapbook', 'ph-instant-develop'], extra: { intro: 'photo-stack' } },
  { key: 'podcast', name: 'Podcast & Interview', group: 'Social', look: 'modern-clean', motion: 'handheld', caption: 'karaoke', flavor: 'viral', transitions: ['zoom-cut', 'flash-white'], inserts: ['ph-circle-profile', 'lt-pill', 'so-comment'] },
  { key: 'anime', name: 'Anime & Manga Recap', group: 'Story', look: 'youtube-explainer', motion: 'snap-zoom', caption: 'shadow-3d', flavor: 'hype', transitions: ['flash-white', 'spin-zoom', 'diagonal-wipe'], inserts: ['ph-split-diagonal', 'ti-zoom', 'kinetic-text'], extra: { intro: 'kinetic' } },
];

interface Variant { key: string; name: string; desc: string; apply: (g: Genre) => Partial<VideoStyle> }
const VARIANTS: Variant[] = [
  { key: 'classic', name: 'Classic', desc: 'the genre’s signature look and pacing', apply: (g) => ({ motion: g.motion, transitions: g.transitions, caption: g.caption, look: g.look, flavor: g.flavor }) },
  { key: 'cinematic', name: 'Cinematic', desc: 'parallax push-ins, light leaks, zoom-throughs, letterbox captions', apply: (g) => ({ motion: 'parallax', amount: 0.1, transitions: ['light-leak', 'zoom-through', 'fade-black'], transitionDuration: 0.6, caption: 'letterbox', look: ['horror', 'true-crime', 'newsreel-ww2', 'national-archive', 'old-photo-album', 'cctv', 'evidence'].includes(g.look) ? g.look : 'cinematic-epic', flavor: g.flavor === 'horror' || g.flavor === 'true-crime' ? g.flavor : 'cinematic', intro: 'cinematic-intro' }) },
  { key: 'shorts', name: 'Shorts / Fast', desc: 'beat-pulse cuts, swipes, bold one-word captions — made for 9:16', apply: (g) => ({ motion: 'beat-pulse', amount: 0.12, transitions: ['zoom-cut', 'whip-left', 'flash-white'], transitionDuration: 0.22, punchIn: true, caption: 'hormozi', flavor: g.flavor === 'calm' || g.flavor === 'documentary' ? 'viral' : g.flavor === 'horror' ? 'horror' : 'hype', intro: 'kinetic', subscribe: true }) },
  { key: 'minimal', name: 'Minimal', desc: 'slow floats, soft dissolves, clean small captions', apply: (g) => ({ motion: 'float-up', amount: 0.06, transitions: ['dissolve'], transitionDuration: 0.9, punchIn: false, caption: 'minimal', look: g.look === 'horror' ? 'film-noir' : 'modern-clean', flavor: 'calm' }) },
  { key: 'retro', name: 'Retro Film', desc: 'VHS / Super 8 grain, glitch & RGB hits, typewriter captions', apply: (g) => ({ motion: 'handheld', amount: 0.09, transitions: ['rgb-split', 'film-burn', 'glitch'], transitionDuration: 0.4, caption: 'typewriter', look: ['kids', 'memories', 'travel', 'food', 'luxury'].includes(g.key) ? 'super8' : 'vhs-90s', flavor: 'retro', intro: 'typewriter' }) },
  { key: 'dark', name: 'Dark & Moody', desc: 'noir grade, vertigo pushes, black dips, tension sounds', apply: (g) => ({ motion: 'vertigo', amount: 0.1, transitions: ['flash-black', 'fade-black', 'diagonal-wipe'], transitionDuration: 0.5, caption: 'doc-serif', look: g.look === 'cctv' ? 'cctv' : 'film-noir', flavor: g.flavor === 'kids' ? 'storytelling' : g.flavor === 'hype' || g.flavor === 'viral' ? 'cinematic' : 'true-crime', intro: 'glitch' }) },
  { key: 'velocity', name: 'Velocity Edit', desc: 'speed-ramp zooms, spin & zoom-through hits, flash cuts', apply: (g) => ({ motion: 'velocity', amount: 0.11, transitions: ['zoom-through', 'whip-left', 'flash-white'], transitionDuration: 0.35, punchIn: true, caption: 'word-pop', flavor: g.flavor === 'calm' ? 'cinematic' : g.flavor === 'horror' ? 'horror' : 'hype' }) },
];

function generateStyles(): VideoStyle[] {
  const out: VideoStyle[] = [];
  for (const g of GENRES) for (const v of VARIANTS) {
    const ap = v.apply(g);
    out.push({
      id: `${g.key}--${v.key}`, name: `${g.name} · ${v.name}`, group: g.group,
      desc: `${g.name}: ${v.desc}`,
      motion: g.motion, amount: 0.09, transitions: g.transitions, transitionDuration: 0.5, punchIn: false,
      caption: g.caption, look: g.look, flavor: g.flavor,
      outro: g.group !== 'Social' && v.key !== 'shorts',
      inserts: v.key === 'minimal' ? g.inserts.slice(0, 1) : g.inserts,
      ...g.extra,
      ...ap,
      ...(g.extra?.countdown ? { countdown: g.extra.countdown } : {}),
    });
  }
  return out;
}
VIDEO_STYLES.push(...generateStyles());

// ─── 105 more: documentary genres × documentary cuts (v2.5) ──────
// Restrained, broadcast-style edits built on the Documentary Pro templates —
// slow motivated camera moves, dissolves and dips to black, serif supers.
const DOC_GENRES: Genre[] = [
  { key: 'cold-war', name: 'Cold War Files', group: 'History', look: 'newsreel-ww2', motion: 'documentary', caption: 'doc-serif', flavor: 'documentary', transitions: ['fade-black', 'dissolve'], inserts: ['doc-redacted', 'doc-date-slate', 'doc-archive-stamp'], extra: { timeline: true, mapPin: true } },
  { key: 'royals', name: 'Royal History', group: 'History', look: 'national-archive', motion: 'slow-reveal', caption: 'doc-serif', flavor: 'documentary', transitions: ['dissolve', 'light-leak'], inserts: ['doc-name-title', 'ph-frame-gold', 'doc-date-slate'], extra: { intro: 'title-card' } },
  { key: 'disasters', name: 'Disasters & Survival', group: 'Documentary', look: 'cinematic-epic', motion: 'cinematic', caption: 'karaoke', flavor: 'cinematic', transitions: ['fade-black', 'dissolve'], inserts: ['doc-stat', 'doc-clock', 'doc-memorial'], extra: { labels: 3 } },
  { key: 'ocean', name: 'Ocean & Shipwrecks', group: 'Documentary', look: 'nat-geo', motion: 'diagonal-drift', caption: 'doc-serif', flavor: 'documentary', transitions: ['dissolve', 'light-leak'], inserts: ['doc-map-route', 'doc-date-slate', 'doc-compare-stat'], extra: { mapPin: true } },
  { key: 'archaeology', name: 'Archaeology & Lost Cities', group: 'History', look: 'national-archive', motion: 'documentary', caption: 'doc-serif', flavor: 'documentary', transitions: ['dissolve', 'film-burn'], inserts: ['doc-location', 'doc-then-now', 'ph-zoom-detail'], extra: { timeline: true } },
  { key: 'conspiracy', name: 'Conspiracies & Cover-ups', group: 'Mystery & Horror', look: 'evidence', motion: 'vertigo', caption: 'typewriter', flavor: 'true-crime', transitions: ['fade-black', 'dissolve'], inserts: ['doc-redacted', 'doc-evidence-tag', 'doc-highlight'], extra: { spotlight: true } },
  { key: 'heists', name: 'Heists & Scams', group: 'True Crime', look: 'true-crime', motion: 'handheld', caption: 'karaoke', flavor: 'true-crime', transitions: ['film-burn', 'fade-black'], inserts: ['doc-stat', 'doc-name-title', 'doc-evidence-tag'] },
  { key: 'aviation', name: 'Aviation Mysteries', group: 'Documentary', look: 'cinematic-epic', motion: 'parallax', caption: 'doc-serif', flavor: 'cinematic', transitions: ['dissolve', 'fade-black'], inserts: ['doc-map-route', 'doc-clock', 'doc-chyron'], extra: { mapPin: true } },
  { key: 'medicine', name: 'Medical Stories', group: 'Education', look: 'modern-clean', motion: 'storytelling', caption: 'minimal', flavor: 'documentary', transitions: ['dissolve', 'wipe-left'], inserts: ['doc-stat', 'doc-name-title', 'doc-quote'] },
  { key: 'empires', name: 'Rise & Fall of Empires', group: 'History', look: 'history-channel', motion: 'parallax', caption: 'doc-serif', flavor: 'cinematic', transitions: ['dissolve', 'film-burn'], inserts: ['doc-timeline-bar', 'doc-chapter', 'doc-location'], extra: { timeline: true } },
  { key: 'courtroom', name: 'Courtroom & Trials', group: 'True Crime', look: 'film-noir', motion: 'slow-reveal', caption: 'doc-serif', flavor: 'true-crime', transitions: ['fade-black', 'dissolve'], inserts: ['doc-witness', 'doc-quote', 'doc-name-title'] },
  { key: 'investigation', name: 'Investigative Report', group: 'News', look: 'modern-clean', motion: 'news', caption: 'minimal', flavor: 'news', transitions: ['wipe-left', 'dissolve'], inserts: ['doc-chyron', 'doc-source', 'doc-highlight'], extra: { labels: 3 } },
  { key: 'climate', name: 'Climate & Planet', group: 'Education', look: 'nat-geo', motion: 'documentary', caption: 'minimal', flavor: 'documentary', transitions: ['dissolve', 'light-leak'], inserts: ['doc-then-now', 'doc-stat', 'doc-compare-stat'] },
  { key: 'engineering', name: 'Engineering Marvels', group: 'Education', look: 'modern-clean', motion: 'parallax', caption: 'minimal', flavor: 'tech', transitions: ['dissolve', 'zoom-through'], inserts: ['doc-stat', 'doc-location', 'doc-timeline-bar'] },
  { key: 'legends', name: 'Urban Legends', group: 'Mystery & Horror', look: 'horror', motion: 'handheld', caption: 'fade-line', flavor: 'horror', transitions: ['fade-black', 'dissolve'], inserts: ['doc-question', 'doc-keyword', 'doc-witness'] },
];
const NOIR_LOOKS = ['horror', 'true-crime', 'evidence', 'film-noir', 'newsreel-ww2', 'national-archive', 'cctv'];
const DOC_VARIANTS: Variant[] = [
  { key: 'classic', name: 'Classic', desc: 'the genre’s signature look and pacing', apply: (g) => ({ motion: g.motion, transitions: g.transitions, caption: g.caption, look: g.look, flavor: g.flavor, tplAnim: 'rise' }) },
  { key: 'cinematic', name: 'Cinematic', desc: 'parallax moves, light leaks, letterbox captions, focus-pull titles', apply: (g) => ({ motion: 'parallax', amount: 0.09, transitions: ['light-leak', 'fade-black', 'dissolve'], transitionDuration: 0.7, caption: 'letterbox', look: NOIR_LOOKS.includes(g.look) ? g.look : 'cinematic-epic', flavor: g.flavor === 'horror' || g.flavor === 'true-crime' ? g.flavor : 'cinematic', intro: 'cinematic-intro', tplLook: 'streaming', tplAnim: 'blur' }) },
  { key: 'minimal', name: 'Minimal', desc: 'slow reveals, long dissolves, small clean captions', apply: (g) => ({ motion: 'slow-reveal', amount: 0.06, transitions: ['dissolve'], transitionDuration: 1.0, punchIn: false, caption: 'minimal', flavor: 'calm', tplLook: 'minimal', tplAnim: 'fade' }) },
  { key: 'noir', name: 'Noir', desc: 'black & white grade, dolly pushes, dips to black', apply: (g) => ({ motion: 'vertigo', amount: 0.08, transitions: ['fade-black', 'dissolve'], transitionDuration: 0.7, caption: 'doc-serif', look: 'film-noir', flavor: g.flavor === 'calm' ? 'documentary' : 'true-crime', tplLook: 'noir', tplAnim: 'fade' }) },
  { key: 'archive', name: 'Archive Film', desc: 'old-film grade, typewriter captions and archive stamps', apply: (g) => ({ motion: 'documentary', amount: 0.07, transitions: ['film-burn', 'dissolve'], transitionDuration: 0.6, caption: 'typewriter', look: g.look === 'newsreel-ww2' ? 'newsreel-ww2' : 'national-archive', flavor: 'documentary', intro: 'typewriter', tplLook: 'archive', tplAnim: 'typewriter', inserts: ['doc-archive-stamp', ...g.inserts.slice(0, 2)] }) },
  { key: 'investigative', name: 'Investigative', desc: 'slow push-ins, document inserts, highlighted lines, wipes', apply: (g) => ({ motion: 'slow-reveal', amount: 0.08, transitions: ['wipe-left', 'dissolve'], transitionDuration: 0.5, caption: 'keyword', flavor: g.flavor === 'calm' ? 'news' : g.flavor, documentZoom: true, tplLook: 'crime', tplAnim: 'wipe-right', inserts: ['doc-highlight', 'doc-source', ...g.inserts.slice(0, 1)] }) },
  { key: 'shorts', name: 'Shorts', desc: '9:16 pacing: snap zooms, bold captions, pop-in supers', apply: (g) => ({ motion: 'snap-zoom', amount: 0.1, transitions: ['zoom-cut', 'dissolve'], transitionDuration: 0.25, punchIn: true, caption: 'hormozi', flavor: g.flavor === 'horror' ? 'horror' : 'viral', intro: 'kinetic', subscribe: true, tplAnim: 'pop', inserts: g.inserts.slice(0, 2) }) },
];
for (const g of DOC_GENRES) for (const v of DOC_VARIANTS) {
  const ap = v.apply(g);
  VIDEO_STYLES.push({
    id: `${g.key}--${v.key}`, name: `${g.name} · ${v.name}`, group: g.group,
    desc: `${g.name}: ${v.desc}`,
    motion: g.motion, amount: 0.08, transitions: g.transitions, transitionDuration: 0.6, punchIn: false,
    caption: g.caption, look: g.look, flavor: g.flavor,
    outro: v.key !== 'shorts', intro: 'title-card',
    inserts: g.inserts,
    ...g.extra,
    ...ap,
  });
}

// ─── 40 more: Explorer documentaries (v2.7) ───────────────────────
// The grammar of today's big YouTube documentary channels (wildlife,
// expeditions, prehistoric life, extreme places), measured on reference
// videos: ~95% hard cuts on the narration, a new shot every ~2.5–3 s (long
// images are re-framed: wide → close on another part), slow push-ins and
// pans, white heavy caps with one orange key word instead of running
// subtitles, target rings / radar pulses / loupes / danger meters, teal-amber
// grade with deep blacks, vignette and light grain, whooshes only when text
// appears, a dip to black at chapters.
const EXPLORER_MOVES: MotionStyleId[] = ['documentary', 'slow-reveal', 'parallax', 'diagonal-drift', 'tilt-up', 'push-pull', 'slideshow', 'cinematic', 'tilt-down', 'storytelling'];
const EXP_GENRES: { key: string; name: string; inserts: string[]; motion: MotionStyleId; flavor: string }[] = [
  { key: 'wildlife-x', name: 'Wildlife Explorer', inserts: ['ex-target', 'ex-loupe', 'ex-danger'], motion: 'documentary', flavor: 'documentary' },
  { key: 'jungle-x', name: 'Deep Jungle Expedition', inserts: ['ex-ping', 'ex-radar', 'ex-danger'], motion: 'slow-reveal', flavor: 'cinematic' },
  { key: 'prehistoric-x', name: 'Prehistoric Beasts', inserts: ['ex-blueprint', 'ex-target', 'ex-heartbeat'], motion: 'parallax', flavor: 'cinematic' },
  { key: 'extreme-x', name: 'Extreme Places', inserts: ['ex-ping', 'ex-radar', 'ex-heartbeat'], motion: 'diagonal-drift', flavor: 'cinematic' },
  { key: 'predators-x', name: 'Apex Predators', inserts: ['ex-target', 'ex-danger', 'ex-heartbeat'], motion: 'push-pull', flavor: 'true-crime' },
  { key: 'ocean-x', name: 'Ocean Depths', inserts: ['ex-radar', 'ex-loupe', 'ex-ping'], motion: 'slow-reveal', flavor: 'documentary' },
  { key: 'polar-x', name: 'Polar & Desert Survival', inserts: ['ex-ping', 'ex-heartbeat', 'ex-danger'], motion: 'slideshow', flavor: 'cinematic' },
  { key: 'evolution-x', name: 'Evolution Explained', inserts: ['ex-blueprint', 'ex-loupe', 'ex-target'], motion: 'documentary', flavor: 'documentary' },
  { key: 'insects-x', name: 'Insects & Tiny Monsters', inserts: ['ex-loupe', 'ex-blueprint', 'ex-danger'], motion: 'push-pull', flavor: 'horror' },
  { key: 'caves-x', name: 'Caves & Underground', inserts: ['ex-radar', 'ex-heartbeat', 'ex-ping'], motion: 'tilt-down', flavor: 'horror' },
];
const EXP_VARIANTS: { key: string; name: string; desc: string; v: Partial<VideoStyle> }[] = [
  { key: 'explorer', name: 'Explorer', desc: 'hard cuts, a new shot every ~3 s, orange keyword callouts, target rings, teal-amber grade', v: { shotLength: 3, caption: 'callout', detect: 'normal', intro: 'hook', amount: 0.09 } },
  { key: 'fast-hook', name: 'Fast Hook', desc: 'faster rhythm (~2.2 s shots), punch-ins on key words, more callouts — high retention', v: { shotLength: 2.2, caption: 'callout', detect: 'rich', punchIn: true, intro: 'hook', amount: 0.1 } },
  { key: 'long-form', name: 'Long-form', desc: 'for 30 min – 2 h videos: ~4 s shots, fewer graphics, callouts at the bottom', v: { shotLength: 4, caption: 'callout-low', detect: 'light', amount: 0.08 } },
  { key: 'shorts-x', name: 'Shorts', desc: '9:16: ~1.8 s shots, centred keyword callouts, punch-ins', v: { shotLength: 1.8, caption: 'callout', detect: 'rich', punchIn: true, amount: 0.11, subscribe: true } },
];
for (const g of EXP_GENRES) for (const ev of EXP_VARIANTS) {
  VIDEO_STYLES.push({
    id: `${g.key}--${ev.key}`, name: `${g.name} · ${ev.name}`, group: 'Explorer Documentary',
    desc: `${g.name}: ${ev.desc}`,
    motion: g.motion, amount: 0.09, transitions: ['fade-black', 'dissolve'], transitionDuration: 0.5, punchIn: false,
    caption: 'callout', look: 'explorer-doc', flavor: g.flavor,
    motionSet: [g.motion, ...EXPLORER_MOVES.filter((m) => m !== g.motion)].slice(0, 10),
    tplLook: 'explorer', tplAnim: 'builtin', pacing: 'hard-cut', sfxEveryCut: false,
    inserts: ev.key === 'long-form' ? g.inserts.slice(0, 2) : g.inserts,
    outro: ev.key !== 'shorts-x',
    ...ev.v,
  });
}

// ─── Documentary 1 … 10: complete packs (v2.8) ────────────────────
// Each pack has its own graphics (intro, chapters, names/places, numbers,
// statements, dates, quotes, outro), its own way of animating text, its own
// colours, grade, captions, camera moves, pacing and sounds.
const PACK_CHAPTER_TR: Record<number, string> = { 1: 'fade-black', 2: 'fade-black', 3: 'flash-black', 4: 'film-burn', 5: 'film-burn', 6: 'fade-black', 7: 'wipe-left', 8: 'light-leak', 9: 'rgb-split', 10: 'zoom-through', 11: 'light-leak' };
const PACK_TPL_LOOK: Record<number, string> = { 1: 'explorer', 2: 'natgeo', 3: 'modern', 4: 'crime', 5: 'archive', 6: 'streaming', 7: 'ocean', 8: 'minimal', 9: 'crime', 10: 'modern', 11: 'crime' };
const PACK_INSERTS: Record<number, string[]> = {
  1: ['ex-target', 'ex-handdrawn', 'ex-photo-card', 'ex-strip-reveal'],
  2: ['ex-photo-card', 'ex-selection', 'ex-strip-reveal'],
  3: ['ex-handdrawn', 'ex-selection', 'ex-loupe', 'ex-blueprint'],
  4: ['ex-selection', 'doc-evidence-tag', 'doc-redacted', 'ex-loupe'],
  5: ['ex-photo-card', 'doc-archive-stamp', 'ph-frame-gold'],
  6: ['ex-photo-card', 'doc-letterbox-title'],
  7: ['ex-selection', 'doc-chyron', 'ex-photo-card'],
  8: ['ex-photo-card', 'ex-loupe'],
  9: ['ex-strip-reveal', 'ex-radar', 'ex-handdrawn'],
  10: ['ex-target', 'ex-radar', 'ex-blueprint', 'ex-selection'],
  11: ['hd-desk-photo', 'hd-markup', 'hd-typed-caption', 'hd-clipping', 'hd-desk-collage'],
};
const PACK_CUTS: { key: string; name: string; desc: string; v: (p: typeof DOC_PACKS[number]) => Partial<VideoStyle> }[] = [
  { key: '', name: '', desc: '', v: (p) => ({ shotLength: p.style.shotLength, detect: 'normal', chapters: 3 }) },
  { key: 'fast', name: 'Fast Hook', desc: 'faster shots, more graphics, punch-ins — high retention', v: (p) => ({ shotLength: Math.max(1.8, Math.round(p.style.shotLength * 0.72 * 10) / 10), detect: 'rich', punchIn: true, chapters: 3, amount: p.style.amount + 0.01 }) },
  { key: 'long', name: 'Long-form', desc: 'calmer shots and fewer graphics for 30 min – 2 h videos', v: (p) => ({ shotLength: p.style.shotLength + 1, detect: 'light', chapters: 5, amount: Math.max(0.05, p.style.amount - 0.01) }) },
];
for (const p of DOC_PACKS) for (const c of PACK_CUTS) {
  const st = p.style;
  VIDEO_STYLES.push({
    id: `pack-${p.n}${c.key ? '--' + c.key : ''}`,
    name: `Documentary ${p.n} · ${p.name}${c.name ? ' · ' + c.name : ''}`,
    group: 'Documentary Packs',
    desc: `${p.desc}${c.desc ? ' — ' + c.desc : ''}`,
    motion: st.motion as MotionStyleId, amount: st.amount, transitions: st.transitions, transitionDuration: 0.5, punchIn: st.punchIn,
    caption: st.caption, look: st.look, flavor: st.flavor, grade: st.grade as GradePresetId,
    motionSet: st.moves as MotionStyleId[], tplLook: PACK_TPL_LOOK[p.n] || 'original', tplAnim: 'builtin',
    pacing: st.pacing, sfxEveryCut: false, pack: p.n, outro: true, chapterTransition: PACK_CHAPTER_TR[p.n],
    inserts: c.key === 'long' ? PACK_INSERTS[p.n].slice(0, 2) : PACK_INSERTS[p.n],
    ...c.v(p),
  });
}

// ─── Every style: 10 camera moves + a template look/animation ────
const SETS: Record<string, MotionStyleId[]> = {
  calm: ['documentary', 'slow-reveal', 'tilt-up', 'diagonal-drift', 'storytelling', 'parallax', 'tilt-down', 'cinematic', 'float-up', 'push-pull'],
  cinematic: ['parallax', 'cinematic', 'slow-reveal', 'vertigo', 'diagonal-drift', 'documentary', 'orbit', 'tilt-up', 'push-pull', 'storytelling'],
  tense: ['handheld', 'slow-reveal', 'vertigo', 'cinematic', 'documentary', 'tilt-down', 'diagonal-drift', 'push-pull', 'parallax', 'snap-zoom'],
  news: ['news', 'documentary', 'slideshow', 'parallax', 'tilt-up', 'diagonal-drift', 'cinematic', 'push-pull', 'slow-reveal', 'storytelling'],
  dreamy: ['dreamy', 'float-up', 'storytelling', 'slow-reveal', 'parallax', 'documentary', 'tilt-up', 'diagonal-drift', 'push-pull', 'cinematic'],
  energy: ['viral', 'beat-pulse', 'snap-zoom', 'whip-settle', 'explainer', 'push-pull', 'parallax', 'news', 'elastic', 'velocity'],
  velocity: ['velocity', 'snap-zoom', 'whip-settle', 'parallax', 'push-pull', 'beat-pulse', 'impact-shake', 'spiral', 'elastic', 'viral'],
};
const SET_OF: Partial<Record<MotionStyleId, string>> = {
  velocity: 'velocity', viral: 'energy', 'beat-pulse': 'energy', 'snap-zoom': 'energy', elastic: 'energy', explainer: 'energy', 'whip-settle': 'energy', 'impact-shake': 'energy',
  handheld: 'tense', vertigo: 'tense', news: 'news', slideshow: 'news', dreamy: 'dreamy', 'float-up': 'dreamy',
  parallax: 'cinematic', cinematic: 'cinematic', trailer: 'cinematic', orbit: 'cinematic', spiral: 'cinematic',
};
/** The style's own move first, then 9 that suit it — never the same move twice in a row. */
export function motionSetFor(motion: MotionStyleId): MotionStyleId[] {
  const base = SETS[SET_OF[motion] || 'calm'];
  return [motion, ...base.filter((m) => m !== motion)].slice(0, 10);
}
const LOOK_FOR: Record<string, string> = {
  horror: 'crime', 'true-crime': 'crime', evidence: 'crime', cctv: 'crime', 'film-noir': 'noir',
  'national-archive': 'archive', 'newsreel-ww2': 'archive', 'old-photo-album': 'paper', super8: 'paper', 'vhs-90s': 'archive',
  'nat-geo': 'natgeo', 'history-channel': 'history', 'cinematic-epic': 'streaming', 'modern-clean': 'modern',
  'youtube-explainer': 'sunset', 'dreamy-ai': 'royal',
};
const ANIM_FOR: Record<string, string> = { classic: 'rise', cinematic: 'blur', shorts: 'pop', minimal: 'fade', retro: 'typewriter', dark: 'fade', velocity: 'zoom-out' };
for (const v of VIDEO_STYLES) {
  if (!v.motionSet) v.motionSet = motionSetFor(v.motion);
  if (!v.tplLook) v.tplLook = v.group === 'Tech' ? 'tech' : v.id.startsWith('luxury') ? 'luxe' : LOOK_FOR[v.look] || 'original';
  if (!v.tplAnim) v.tplAnim = ANIM_FOR[v.id.split('--')[1] || ''] || 'builtin';
}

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

  const P = v.pack ? DOC_PACKS.find((x) => x.n === v.pack) : undefined;
  if (P) {
    // hook line: the part after "Picture this:" etc., up to 10 words, not ending on a small word
    const first = ((project.transcript || []).slice(0, 40).map((x) => x.word.trim()).join(' ') || segs[0]?.text || project.name).split(/(?<=[.!?])\s/)[0].replace(/[.!?]+$/, '');
    const colon = first.indexOf(':');
    let hw = (colon > 0 && first.slice(0, colon).split(/\s+/).length <= 4 ? first.slice(colon + 1) : first).trim().split(/\s+/).slice(0, 10);
    while (hw.length > 3 && /^(the|a|an|of|in|on|at|to|and|or|with|for|from|by|exact|very)$/i.test(hw[hw.length - 1])) hw = hw.slice(0, -1);
    const hook = hw.join(' ');
    const kws = extractKeywords(hook, 3);
    const accent = kws.find((w) => /^\p{Lu}/u.test(w)) || kws[0] || '';
    add(packTemplateId(P, 'intro'), 0, 3.5, { title: hook, highlight: accent, sub: project.name });
    // the outro is reserved before anything else is placed
    if (v.outro) add(packTemplateId(P, 'outro'), Math.max(0, total - 5.5), 5.5, {});
  }
  if (!P && v.intro === 'title-card') add('title-card', 0, 4, { title, sub: firstLine });
  if (v.intro === 'cinematic-intro') add('cinematic-intro', 0, 4.5, { title: title.split('').join(' ').slice(0, 40), sub: 'A STORY IN ' + Math.max(1, v.chapters || 1) + ' PARTS' });
  if (v.intro === 'hook') add('title-card', 0, 2.8, { title: firstLine.toUpperCase(), sub: '' });
  if (v.intro === 'photo-stack') add('photo-stack', 0, 4.5, { caption: project.name });
  if (v.intro === 'kinetic') add('kinetic-text', 0, 3.2, { text: firstLine.toUpperCase() });
  if (v.intro === 'typewriter') add('typewriter-title', 0, 4.5, { title: project.name, sub: yearOf(segs.map((x) => x.text).join(' ')) || firstLine.split(/\s+/).slice(0, 5).join(' ') });
  if (v.intro === 'glitch') add('glitch-title', 0, 3.5, { title: title.slice(0, 22), sub: firstLine.split(/\s+/).slice(0, 6).join(' ') });
  const at = (frac: number) => segs[Math.min(segs.length - 1, Math.max(1, Math.floor(segs.length * frac)))];

  if (v.chapters && segs.length > 3) {
    // packs: about one chapter per 2 minutes, at most the style's number
    const n = Math.min(v.chapters, Math.floor(segs.length / 2), P ? Math.floor(total / 120) : Infinity);
    for (let k = 1; k <= n; k++) {
      const s = segs[Math.min(segs.length - 1, Math.round((k * segs.length) / (n + 1)))];
      const kw = extractKeywords(s.text, 2).map((w) => w[0].toUpperCase() + w.slice(1)).join(' & ') || `Part ${k + 1}`;
      if (P) {
        const head = s.text.replace(/^(and|but|so|then|now|years later|later|meanwhile)[, ]+/i, '').split(/[,.;:!?]/)[0].split(/\s+/).slice(0, 5).join(' ');
        add(packTemplateId(P, 'chapter'), s.startTime, 3, { num: `Chapter ${k + 1}`, title: head || kw });
      }
      else add('chapter-card', s.startTime, 3, { num: `CHAPTER ${k + 1}`, title: kw });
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
      let sg = segs[Math.min(segs.length - 1, 1 + Math.floor(((k + 0.5) * (segs.length - 1)) / n))];
      if (NEEDS_NAME.has(tid)) {
        // pins / targets / radar point at something with a name: use the nearest sentence that has one
        const at = segs.indexOf(sg);
        const named = [...segs.slice(at), ...segs.slice(0, at).reverse()].find((x) => properOf(x.text));
        if (!named) return;
        sg = named;
      }
      add(tid, sg.startTime + 0.3, Math.min(templateDefaultDur(tid), Math.max(2.5, sg.endTime - sg.startTime - 0.3)), fillTexts(tid, sg.text, project.name));
    });
  }
  if (v.outro && !P) add('outro-card', Math.max(0, total - 5.5), 5.5, { title: 'Thanks for watching', cta: 'SUBSCRIBE FOR MORE', next: 'Next: another untold story' });
  if (v.detect) {
    // the script's own important moments (numbers, places, people, key words…), in the style's graphics
    try {
      const existing = [...(project.templateInstances || []), ...out];
      const p2 = { ...project, templateInstances: existing };
      const explorer = v.tplLook === 'explorer';
      for (const m of pickMoments(p2, detectMoments(p2), v.detect)) {
        const inst = (P && momentToPack(m, P.n)) || momentToInstance(m, explorer);
        if (inst.start + inst.duration > total || !free(inst.start, inst.start + inst.duration)) continue;
        inst.auto = true;
        out.push(inst); taken.push([inst.start, inst.start + inst.duration]);
      }
    } catch { /* detection is optional */ }
  }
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
    motionSet: v.motionSet, pacing: v.pacing, shotLength: v.shotLength, chapterTransition: v.chapterTransition,
  };
  if (v.grade && opts.look && up.grade) up.grade = { ...up.grade, preset: v.grade };
  // the style's template look, unless the user picked their own
  if (!project.templateLook?.locked) up.templateLook = { look: v.tplLook, anim: v.tplAnim };
  if (opts.captions) up.captions = { ...(project.captions || { enabled: true }), enabled: project.captions?.enabled ?? true, styleId: v.caption, overrides: undefined };
  if (opts.sounds) {
    const mix = { ...DEFAULT_AUDIO_MIX, ...(project.audioMix || {}) };
    up.audioMix = { ...mix, sfx: { ...DEFAULT_AUDIO_MIX.sfx, ...(mix.sfx || {}), smart: true, flavor: v.flavor || flavorForPack(v.id), ...(v.sfxEveryCut !== undefined ? { everyCut: v.sfxEveryCut } : {}) } };
  }
  const userTemplates = (project.templateInstances || []).filter((t) => !t.auto);
  up.templateInstances = opts.templates ? [...userTemplates, ...buildAutoTemplates(v, { ...project, templateInstances: userTemplates })].sort((a, b) => a.start - b.start) : userTemplates;
  return up;
}

const templateDefaultDur = (id: string) => templateDef(id)?.defaultDuration || 4;
const NEEDS_NAME = new Set(['ex-ping', 'ex-target', 'ex-radar']);
/** A real name in the sentence (capitalised mid-sentence word), if any. */
const properOf = (sentence: string) => extractKeywords(sentence, 3).find((w) => /^\p{Lu}/u.test(w) && !/^\d+$/.test(w));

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
  if (id.startsWith('hd-')) {
    // History Desk: short hand-written / typed texts from the sentence
    const words = sentence.replace(/[.!?]+$/, '').split(/\s+/);
    const cap = (w: string) => w[0].toUpperCase() + w.slice(1);
    if (id === 'hd-desk-photo') out.caption = [proper, year].filter(Boolean).join(', ') || (kw[0] ? cap(kw[0]) : '');
    if (id === 'hd-markup') out.label = proper || kw.slice(0, 2).join(' ') || 'Look here';
    if (id === 'hd-typed-caption') out.text = year ? `${year} — ${proper || kw.slice(0, 2).join(' ')}` : words.slice(0, 8).join(' ');
    if (id === 'hd-clipping') { out.headline = words.slice(0, 7).join(' '); const st = (sentence.match(/\b(failed|dead|killed|lost|secret|classified|missing|guilty|banned|denied)\b/i) || [''])[0]; out.stamp = st ? cap(st.toLowerCase()) : ''; }
    if (id === 'hd-desk-collage') { kw.slice(0, 3).forEach((w, i) => { out['c' + (i + 1)] = cap(w); }); out.note = year || ''; }
    return out;
  }
  if (id.startsWith('ex-')) {
    // Explorer graphics: only a real name from the sentence, otherwise the template's own clean wording
    if (proper) for (const k of ['label', 'place', 'title']) if (d.fields.some((x) => x.key === k) && id !== 'ex-danger' && id !== 'ex-heartbeat') out[k] = proper;
    if (id === 'ex-blueprint') out.fig = `FIG. 01 — ${(proper || kw[0] || 'detail').toUpperCase()}`;
    if (id === 'ex-ping') out.coords = '';
    if (id === 'ex-target' || id === 'ex-radar') out.sub = year || '';
    if (id === 'ex-loupe') out.label = proper ? `${proper} — up close` : 'Look closer';
    if (id === 'ex-handdrawn') out.label = (kw[0] || 'look here').toLowerCase();
    if (id === 'ex-selection') out.label = proper || kw[0] || 'Here';
    if (id === 'ex-photo-card') out.caption = [proper, year].filter(Boolean).join(' · ');
    if (id === 'ex-strip-reveal') { out.title = proper || kw.slice(0, 2).join(' ') || projectName; out.highlight = proper || kw[0] || ''; }
    return out;
  }
  for (const fd of d.fields) {
    const k = fd.key;
    if (k === 'value' && /\d/.test(sentence)) { out[k] = (sentence.match(/\d[\d,.]*/) || [''])[0].replace(/[.,]$/, ''); continue; }
    if (['x', 'y', 'values', 'labels', 'number', 'value', 'prefix', 'suffix', 'stars', 'level', 'zoom'].includes(k)) continue;
    if (k === 'highlight') { out[k] = (proper || kw[0] || '').toUpperCase(); continue; }
    if (k === 'place') { out[k] = proper || phrase; continue; }
    if (k === 'coords') { out[k] = year || ''; continue; }
    if (k === 'fig') { out[k] = `FIG. 01 — ${(kw[0] || 'detail').toUpperCase()}`; continue; }
    if (k === 'name' || k === 'label' || k === 'headline' || k === 'tag') out[k] = (proper || phrase).toUpperCase();
    else if (k === 'title') out[k] = d.group === 'Location & Time' ? (id === 'pl-date' ? (year || phrase) : id === 'pl-day' ? fd.def : (proper || phrase)) : d.group === 'Lower Thirds' ? (year ? `${phrase} · ${year}` : phrase) : phrase;
    else if (k === 'sub' || k === 'detail') out[k] = year || kw.slice(1).join(' · ') || '';
    else if (['text', 'quote', 'body', 'fact', 'caption'].includes(k)) out[k] = id === 'no-chat' ? fd.def : k === 'text' && id === 'ph-phone' ? short.slice(0, 38) : short;
    else if (/^cap[1-3]$/.test(k)) { const w = kw[Number(k[3]) - 1]; if (w) out[k] = w[0].toUpperCase() + w.slice(1); }
    else if (k === 'role') out[k] = kw.slice(1).map((w) => w[0].toUpperCase() + w.slice(1)).join(' · ') || fd.def;
    else if (k === 'years') { const ys = [...new Set((sentence.match(/\b(1[5-9]\d\d|20\d\d)\b/g) || []))]; if (ys.length >= 2) out[k] = ys.slice(0, 3).join(', '); }
  }
  return out;
}
