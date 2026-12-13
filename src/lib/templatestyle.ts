// Template looks + template animations.
//
// LOOK  = the visual identity of every template: accent colour, highlight
//         colour, font pairing and (optionally) a colour treatment such as
//         sepia archive or black & white noir.
// ANIM  = how a template enters and leaves (fade, rise, wipe, iris, flip…).
//
// Both are applied around a template's own draw function, so all templates
// (and any added later) get every look and every animation, and preview ==
// export because both go through drawTemplate.

export interface TemplateLook {
  id: string;
  name: string;
  desc: string;
  accent: string;
  red: string;
  sans: string;
  serif: string;
  impact: string;
  mono: string;
  /** css filter for the whole template layer (colour treatment) */
  filter?: string;
  /** two colours for the UI swatch */
  swatch: [string, string];
}

const SANS0 = '"Segoe UI", Inter, Arial, sans-serif';
const SERIF0 = 'Georgia, "Times New Roman", serif';
const IMPACT0 = 'Impact, "Arial Black", sans-serif';
const MONO0 = '"Courier New", monospace';

const L = (id: string, name: string, desc: string, accent: string, red: string, fonts: Partial<Pick<TemplateLook, 'sans' | 'serif' | 'impact' | 'mono'>>, swatchBg: string, filter?: string): TemplateLook => ({
  id, name, desc, accent, red, sans: fonts.sans || SANS0, serif: fonts.serif || SERIF0, impact: fonts.impact || IMPACT0, mono: fonts.mono || MONO0, filter, swatch: [swatchBg, accent],
});

export const TEMPLATE_LOOKS: TemplateLook[] = [
  L('original', 'Original Gold', 'Gold accent, Georgia + Segoe UI', '#e0b341', '#d7263d', {}, '#0b0d12'),
  L('streaming', 'Streaming Doc', 'Red accent, high-fashion serif — docuseries look', '#e50914', '#e50914', { serif: '"Bodoni MT", Didot, Georgia, serif', sans: '"Segoe UI", Arial, sans-serif' }, '#000000'),
  L('natgeo', 'Wildlife Yellow', 'Yellow frame accent, heavy sans titles', '#ffcc00', '#ffb000', { sans: '"Segoe UI Semibold", "Segoe UI", Arial, sans-serif', impact: '"Arial Black", Impact, sans-serif' }, '#111111'),
  L('history', 'History Channel', 'Antique gold, classical engraved serif', '#c8a24a', '#9e2a2b', { serif: '"Trajan Pro", "Palatino Linotype", "Book Antiqua", Georgia, serif', sans: '"Palatino Linotype", "Book Antiqua", Georgia, serif' }, '#1a140c'),
  L('crime', 'True Crime', 'Police red, condensed headlines', '#ff2e2e', '#ff2e2e', { sans: 'Bahnschrift, "Segoe UI", Arial, sans-serif', impact: '"Bahnschrift Condensed", Bahnschrift, Impact, sans-serif' }, '#0a0a0a'),
  L('archive', 'Archive Typewriter', 'Sepia paper, typewriter text', '#b8925a', '#8c2f1f', { sans: '"Courier New", Courier, monospace', serif: '"Courier New", Courier, monospace', mono: '"Courier New", Courier, monospace' }, '#2a2116', 'sepia(0.7) contrast(1.05)'),
  L('noir', 'Film Noir', 'Black & white, high contrast', '#f2f2f2', '#bdbdbd', { serif: 'Georgia, "Times New Roman", serif' }, '#000000', 'grayscale(1) contrast(1.12)'),
  L('modern', 'Modern Clean', 'Cyan accent, geometric sans', '#22d3ee', '#ff4d6d', { sans: 'Bahnschrift, "Segoe UI", Arial, sans-serif', impact: 'Bahnschrift, "Arial Black", sans-serif' }, '#0b1220'),
  L('tech', 'Tech Terminal', 'Green terminal mono', '#39ff88', '#ff3b6b', { sans: 'Consolas, "Courier New", monospace', mono: 'Consolas, "Courier New", monospace' }, '#04110a'),
  L('royal', 'Royal Purple', 'Violet accent, Palatino serif', '#b794f4', '#e45d8c', { serif: '"Palatino Linotype", "Book Antiqua", Georgia, serif' }, '#140d22'),
  L('minimal', 'Minimal White', 'All white, light sans — calm and premium', '#ffffff', '#ffffff', { sans: '"Segoe UI Light", "Segoe UI", Arial, sans-serif', serif: '"Segoe UI Light", Georgia, serif' }, '#1c1c1c'),
  L('sunset', 'Warm Sunset', 'Orange accent, friendly sans', '#ff8a3d', '#ff5e5e', { sans: '"Trebuchet MS", "Segoe UI", sans-serif' }, '#2a120a'),
  L('ocean', 'Ocean Blue', 'Sky blue accent, clean Verdana', '#38bdf8', '#0ea5e9', { sans: 'Verdana, "Segoe UI", sans-serif' }, '#061826'),
  L('paper', 'Old Paper', 'Brown ink, book serif, faded colour', '#8b5a2b', '#9b2226', { serif: '"Book Antiqua", "Palatino Linotype", Georgia, serif', sans: '"Book Antiqua", Georgia, serif' }, '#2b2015', 'sepia(0.35) saturate(0.85)'),
  L('luxe', 'Gold Luxe', 'Metallic gold, Didot serif', '#d4af37', '#b8860b', { serif: 'Didot, "Bodoni MT", Georgia, serif', sans: '"Segoe UI", Arial, sans-serif' }, '#0d0b06'),
  L('explorer', 'Explorer Orange', 'White heavy caps with an orange key word — modern YouTube documentary', '#ff8a2a', '#ff4d2e', { sans: '"Segoe UI", Arial, sans-serif', impact: '"Segoe UI Black", "Arial Black", Impact, sans-serif', serif: '"Segoe UI Semibold", "Segoe UI", Arial, sans-serif' }, '#0c1418'),
  L('neon', 'Neon Night', 'Magenta + cyan, punchy colour', '#ff3df2', '#00e5ff', { impact: 'Impact, "Arial Black", sans-serif' }, '#0a0012', 'saturate(1.25)'),
];

export interface TemplateAnim { id: string; name: string; desc: string }

export const TEMPLATE_ANIMS: TemplateAnim[] = [
  { id: 'builtin', name: 'Template’s own', desc: 'The animation the template was designed with' },
  { id: 'fade', name: 'Fade', desc: 'Soft fade in and out' },
  { id: 'rise', name: 'Rise', desc: 'Fades in while rising slightly' },
  { id: 'drop', name: 'Drop', desc: 'Falls in from above' },
  { id: 'slide-left', name: 'Slide from right', desc: 'Slides in from the right' },
  { id: 'slide-right', name: 'Slide from left', desc: 'Slides in from the left' },
  { id: 'zoom-in', name: 'Zoom in', desc: 'Grows from small' },
  { id: 'zoom-out', name: 'Zoom out', desc: 'Settles from big' },
  { id: 'pop', name: 'Pop', desc: 'Springy overshoot' },
  { id: 'blur', name: 'Focus pull', desc: 'Comes into focus from a blur' },
  { id: 'wipe-right', name: 'Wipe', desc: 'Revealed left to right' },
  { id: 'wipe-up', name: 'Wipe up', desc: 'Revealed bottom to top' },
  { id: 'iris', name: 'Iris', desc: 'Circle opens from the centre' },
  { id: 'flip', name: 'Flip', desc: 'Unfolds vertically' },
  { id: 'typewriter', name: 'Type on', desc: 'Stepped reveal, like typing' },
  { id: 'glitch', name: 'Glitch', desc: 'Digital jitter in and out' },
];

const LOOK_BY_ID = new Map(TEMPLATE_LOOKS.map((l) => [l.id, l]));
export const templateLook = (id?: string): TemplateLook => LOOK_BY_ID.get(id || 'original') || TEMPLATE_LOOKS[0];
export const templateAnimName = (id?: string) => TEMPLATE_ANIMS.find((a) => a.id === (id || 'builtin'))?.name || 'Template’s own';

/** Project / instance choice. Instance values win over the project default. */
export interface TemplateStyleChoice { look?: string; anim?: string }

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const easeBack = (t: number) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };

export interface AnimFrame {
  alpha: number; dx: number; dy: number; sx: number; sy: number; rot: number;
  blur: number;
  /** clip: fraction revealed for wipes / iris (1 = all) */
  wipe?: { kind: 'right' | 'up' | 'iris'; k: number };
  glitch?: number;
}

/**
 * Envelope for a wrapper animation. `k` is 0→1 on the way in and 1→0 on the
 * way out (mirrored), `t`/`dur` in template time.
 */
export function animFrame(id: string, t: number, dur: number, spd: number): AnimFrame | null {
  if (!id || id === 'builtin') return null;
  const inD = Math.max(0.25, Math.min(0.7, dur * 0.3)) / spd;
  const outD = Math.max(0.2, Math.min(0.45, dur * 0.2)) / spd;
  const ti = Math.min(1, Math.max(0, t / inD));
  const to = Math.min(1, Math.max(0, (dur - t) / outD));
  const k = ti < 1 ? ti : to;
  const f: AnimFrame = { alpha: 1, dx: 0, dy: 0, sx: 1, sy: 1, rot: 0, blur: 0 };
  if (k >= 1) return f;
  const e = easeOut(k);
  switch (id) {
    case 'fade': f.alpha = e; break;
    case 'rise': f.alpha = e; f.dy = (1 - e) * 0.05; break;
    case 'drop': f.alpha = Math.min(1, k * 2); f.dy = -(1 - easeBack(k)) * 0.12; break;
    case 'slide-left': f.alpha = Math.min(1, k * 1.6); f.dx = (1 - e) * 0.35; break;
    case 'slide-right': f.alpha = Math.min(1, k * 1.6); f.dx = -(1 - e) * 0.35; break;
    case 'zoom-in': f.alpha = e; f.sx = f.sy = 0.7 + 0.3 * e; break;
    case 'zoom-out': f.alpha = e; f.sx = f.sy = 1.35 - 0.35 * e; break;
    case 'pop': f.alpha = Math.min(1, k * 3); f.sx = f.sy = Math.max(0.01, 0.6 + 0.4 * easeBack(k)); break;
    case 'blur': f.alpha = e; f.blur = (1 - e) * 14; break;
    case 'wipe-right': f.wipe = { kind: 'right', k: e }; break;
    case 'wipe-up': f.wipe = { kind: 'up', k: e }; break;
    case 'iris': f.wipe = { kind: 'iris', k: e }; break;
    case 'flip': f.sy = Math.max(0.01, e); f.alpha = Math.min(1, k * 2); break;
    case 'typewriter': f.wipe = { kind: 'right', k: Math.floor(k * 14) / 14 }; break;
    case 'glitch': f.alpha = k < 0.15 ? k / 0.15 : 1; f.glitch = 1 - k; f.dx = (Math.sin(t * 97) * 0.02 + Math.sin(t * 211) * 0.01) * (1 - k); break;
    default: f.alpha = e;
  }
  return f;
}
