import { useEffect, useMemo, useState } from 'react';
import { Check, RotateCcw } from 'lucide-react';
import { useStore } from '../../store';
import { FilmFx, GradeSettings } from '../../types';
import { DOC_STYLES, DocStyle, applyDocStyle, styleGrade } from '../../lib/docstyles';
import { DEFAULT_GRADE, drawGradeTints, drawGrain, drawVignette, gradeFilter } from '../../lib/fx';
import { NO_FILM, drawFilmFx, drawFilmFrame, weaveOffset } from '../../lib/filmfx';
import { VIDEO_STYLES, VideoStyle, applyVideoStyle } from '../../lib/videostyles';
import { motionTransform, MOTION_STYLES } from '../../lib/fx';
import { templateLook, templateAnimName } from '../../lib/templatestyle';
import { Save, Trash2 } from 'lucide-react';
import { transitionLayers, maskPath } from '../../lib/transitions';
import { drawFrame } from '../../lib/render';
import { templateDef, drawTemplate, newTemplateInstance } from '../../lib/templates';
import { useImageUrls } from '../EditorScreen';
import { samplePhoto } from './TemplateTab';
import { usePlayheadTime } from './playhead';
import { Btn, HoverCanvas, Section, Select, Slider, Toggle } from '../ui';

/** Paint a frame with a full look (grade + film fx) — used by the style tiles. */
export function paintLook(ctx: CanvasRenderingContext2D, src: CanvasImageSource, sw: number, sh: number, W: number, H: number, g: GradeSettings, t: number) {
  ctx.save();
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  const f = Math.max(W / sw, H / sh) * 1.04;
  const w = weaveOffset(t, g.film?.weave || 0);
  ctx.filter = gradeFilter({ ...g, adaptive: false }, g.preset, null);
  try { ctx.drawImage(src, W / 2 - (sw * f) / 2 + w.dx * W, H / 2 - (sh * f) / 2 + w.dy * H, sw * f, sh * f); } catch { /* not ready */ }
  ctx.filter = 'none';
  ctx.restore();
  if (g.preset !== 'none') drawGradeTints(ctx, g.preset, g.intensity, W, H);
  if (g.film) drawFilmFx(ctx, t, W, H, g.film);
  if (g.vignette) drawVignette(ctx, g.vignetteStrength, W, H);
  if (g.grain) drawGrain(ctx, t, g.grainStrength, W, H);
  if (g.film) drawFilmFrame(ctx, t, W, H, g.film);
}

function useProjectImage(): { img: CanvasImageSource; w: number; h: number } {
  const store = useStore();
  const project = store.currentProject!;
  const [now] = usePlayheadTime(1);
  const clip = project.clips.find((c) => c.isImage && now >= c.start && now < c.start + c.duration) || project.clips.find((c) => c.isImage);
  const urls = useImageUrls(project, clip ? [clip] : []);
  const url = clip ? urls.get(clip.media.id) : undefined;
  const [loaded, setLoaded] = useState<{ img: HTMLImageElement; w: number; h: number } | null>(null);
  useEffect(() => {
    if (!url) return;
    const im = new Image();
    im.onload = () => setLoaded({ img: im, w: im.naturalWidth, h: im.naturalHeight });
    im.src = url;
  }, [url]);
  const fallback = samplePhoto('a', 320, 180);
  return loaded || { img: fallback, w: 320, h: 180 };
}

function StyleTile({ d, active, onApply, src }: { d: DocStyle; active: boolean; onApply: () => void; src: { img: CanvasImageSource; w: number; h: number } }) {
  const g = useMemo(() => styleGrade(d), [d]);
  return (
    <button data-qa="doc-style" onClick={onApply} title={d.desc}
      className={`text-left rounded-md overflow-hidden border bg-ink-900 ${active ? 'border-accent ring-1 ring-accent' : 'border-ink-600 hover:border-ink-400'}`}>
      <div className="relative">
        <HoverCanvas key={(src.img as any).src || 'sample'} w={208} h={117} loop={4} still={0.3} className="w-full h-auto block"
          draw={(ctx, t) => paintLook(ctx, src.img, src.w, src.h, 208, 117, g, t)} />
        {active && <span className="absolute top-1 right-1 bg-accent text-white rounded-full p-0.5"><Check size={10} /></span>}
      </div>
      <div className="px-2 py-1.5">
        <div className="text-xs text-ink-100 truncate">{d.name}</div>
        <div className="text-2xs text-ink-400 line-clamp-2 leading-snug">{d.desc}</div>
      </div>
    </button>
  );
}

/** Live preview of a video template style: two shots, its motion engine and its transition. */
function PackTile({ v, active, onApply, src }: { v: VideoStyle; active: boolean; onApply: () => void; src: { img: CanvasImageSource; w: number; h: number } }) {
  const W = 208, H = 117, SHOT = 1.8, TR = Math.min(0.6, v.transitionDuration);
  const b = samplePhoto('b', 320, 180);
  // documentary packs: show the pack's own intro title and big number animating
  const packInst = useMemo(() => {
    if (!v.pack) return null;
    const a = newTemplateInstance(`pk${v.pack}-intro`, 0);
    a.texts = { ...a.texts, title: 'The last expedition', highlight: 'last', sub: '' };
    return [a, newTemplateInstance(`pk${v.pack}-stat`, 0)];
  }, [v.pack]);
  return (
    <button data-qa="video-style" onClick={onApply} title={`${v.desc}\n\n10 camera moves: ${(v.motionSet || [v.motion]).map((m) => MOTION_STYLES.find((x) => x.id === m)?.name || m).join(' → ')}\nTemplates: ${templateLook(v.tplLook).name} look · ${templateAnimName(v.tplAnim)} animation`}
      className={`text-left rounded-md overflow-hidden border bg-ink-900 ${active ? 'border-accent ring-1 ring-accent' : 'border-ink-600 hover:border-ink-400'}`}>
      <div className="relative">
        <HoverCanvas w={W} h={H} loop={SHOT * 2} still={0.45} className="w-full h-auto block"
          draw={(ctx, t) => {
            const shots = [src.img, b];
            const idx = t < SHOT ? 0 : 1;
            const lt = t - idx * SHOT;
            const tf = (k: number, localT: number) => motionTransform(v.motionSet?.[k] || v.motion, k * 2, k, localT, SHOT, v.amount);
            if (idx === 1 && lt < TR && v.transitions[0]) {
              ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
              for (const L of transitionLayers(v.transitions[0], lt / TR)) {
                const k = L.which === 'prev' ? 0 : 1;
                const base = tf(k, L.which === 'prev' ? SHOT : lt);
                if (L.mask) { if (L.mask.p <= 0) continue; ctx.save(); maskPath(ctx, L.mask.shape, L.mask.p, W, H); ctx.clip(); }
                drawFrame(ctx, shots[k] as any, { ...base, scale: base.scale * L.scale, translateX: base.translateX + L.dx, translateY: base.translateY + L.dy, rotate: base.rotate + (L.rotate || 0), opacity: L.alpha }, W, H, 'cover', false);
                if (L.mask) ctx.restore();
              }
            } else drawFrame(ctx, shots[idx] as any, tf(idx, lt), W, H, 'cover', true);
            if (packInst) drawTemplate(ctx, packInst[idx], idx === 0 ? Math.min(lt + 0.2, SHOT) : lt, W, H, shots[0] as any, shots[1] as any);
          }} />
        {active && <span className="absolute top-1 right-1 bg-accent text-white rounded-full p-0.5"><Check size={10} /></span>}
      </div>
      <div className="px-2 py-1.5">
        <div className="text-xs text-ink-100 truncate">{v.name}</div>
        <div className="text-2xs text-ink-400 line-clamp-2 leading-snug">{v.desc}</div>
      </div>
    </button>
  );
}

function VideoStyleSection({ src }: { src: { img: CanvasImageSource; w: number; h: number } }) {
  const store = useStore();
  const project = store.currentProject!;
  const [tpl, setTpl] = useState(true);
  const [look, setLook] = useState(true);
  const [caps, setCaps] = useState(true);
  const [snd, setSnd] = useState(true);
  const [vg, setVg] = useState('All');
  const [q, setQ] = useState('');
  const [shown, setShown] = useState(24);
  const filtered = VIDEO_STYLES.filter((v) => (vg === 'All' || (v.group || 'Other') === vg)
    && (!q.trim() || q.trim().toLowerCase().split(/\s+/).every((w) => `${v.name} ${v.group} ${v.desc}`.toLowerCase().includes(w))));
  const vGroups = ['All', ...Array.from(new Set(VIDEO_STYLES.map((v) => v.group || 'Other')))];
  const active = project.autoAnimation?.enabled ? project.autoAnimation?.pack : undefined;
  const autoT = (project.templateInstances || []).filter((t) => t.auto);
  const mine = store.settings?.recipes || [];
  const [myName, setMyName] = useState('');
  return (
    <>
    <Section title={`My styles (${mine.length})`}>
      <div data-qa="my-styles" className="space-y-1.5">
        <p className="text-2xs text-ink-400">Make your own style: pick a style below, then change anything — camera moves (Animation tab), template look & animation (Template tab), captions, colour, sounds — and save it here. Saved on this PC for every project.</p>
        <div className="flex gap-1">
          <input className="nle-input py-1 text-xs" placeholder="Name, e.g. My crime doc" value={myName} onChange={(e) => setMyName(e.target.value)} data-qa="my-style-name" />
          <Btn size="sm" variant="primary" data-qa="my-style-save" onClick={() => { store.saveRecipe(myName || `My style ${mine.length + 1}`); setMyName(''); }}><Save size={11} /> Save current</Btn>
        </div>
        {mine.map((r) => (
          <div key={r.id} className="flex items-center gap-1.5 text-xs bg-ink-900 border border-ink-600 rounded px-2 py-1" data-qa="my-style">
            <span className="flex-1 truncate text-ink-100">{r.name}</span>
            <Btn size="sm" variant="subtle" onClick={() => store.applyRecipe(r.id)}>Apply</Btn>
            <button className="text-ink-400 hover:text-red-400" title="Delete" onClick={() => store.deleteRecipe(r.id)}><Trash2 size={12} /></button>
          </div>
        ))}
      </div>
    </Section>
    <Section title="Video template style · animation & story">
      <p className="text-2xs text-ink-400">Changes how the whole video moves and is told: camera motion, transitions, punch-ins, captions and story templates (intro, chapters, labels, outro) placed on your segments. Hover to preview.</p>
      <Toggle checked={tpl} onChange={setTpl} label="Add story templates" hint="Intro, chapter cards, labels, fact boxes, outro — editable in the Template tab" />
      <Toggle checked={look} onChange={setLook} label="Use matching documentary look" />
      <Toggle checked={caps} onChange={setCaps} label="Use matching captions" />
      <Toggle checked={snd} onChange={setSnd} label="Add matching sound effects" hint="Auto sound design with this style's flavour (whooshes, impacts, pops…)" />
      <div className="flex flex-wrap gap-1">
        {vGroups.map((x) => (
          <button key={x} onClick={() => { setVg(x); setShown(24); }} className={`text-2xs px-2 py-0.5 rounded-full border ${vg === x ? 'border-accent text-white bg-accent-soft' : 'border-ink-600 text-ink-300 hover:text-white'}`}>
            {x}{x !== 'All' ? ` ${VIDEO_STYLES.filter((v) => (v.group || 'Other') === x).length}` : ` ${VIDEO_STYLES.length}`}
          </button>
        ))}
      </div>
      <input data-qa="style-search" className="nle-input py-1 text-xs" placeholder={`Search ${VIDEO_STYLES.length} editing styles… (e.g. crime, velocity, kids, retro)`} value={q} onChange={(e) => { setQ(e.target.value); setShown(24); }} />
      <div className="grid grid-cols-2 gap-1.5">
        {filtered.slice(0, shown).map((v) => (
          <PackTile key={v.id} v={v} src={src} active={active === v.id}
            onApply={() => store.updateProject(applyVideoStyle(project, v.id, { templates: tpl && project.processed, look, captions: caps, sounds: snd }))} />
        ))}
        {!filtered.length && <p className="col-span-2 text-2xs text-ink-400">No styles match.</p>}
      </div>
      {filtered.length > shown && <Btn size="sm" variant="subtle" onClick={() => setShown(shown + 24)}>Show more ({filtered.length - shown} left)</Btn>}
      {!project.processed && <p className="text-2xs text-amber-400">Story templates are placed after Process / Auto build (motion & look apply now).</p>}
      {autoT.length > 0 && (
        <p className="text-2xs text-ink-300">Placed {autoT.length} story template{autoT.length > 1 ? 's' : ''}: {[...new Set(autoT.map((t) => templateDef(t.templateId)?.name))].join(', ')}.
          <button className="ml-1 text-accent hover:text-accent-hover" onClick={() => store.updateProject({ templateInstances: (project.templateInstances || []).filter((t) => !t.auto) })}>Remove them</button></p>
      )}
    </Section>
    </>
  );
}

export function StyleTab() {
  const store = useStore();
  const project = store.currentProject!;
  const src = useProjectImage();
  const [withCaptions, setWithCaptions] = useState(true);
  const [group, setGroup] = useState<'All' | DocStyle['group']>('All');
  const g: GradeSettings = { ...DEFAULT_GRADE, ...(project.grade || {}) };
  const film: FilmFx = { ...NO_FILM, ...(g.film || {}) };
  const activeId = project.docStyle?.replace(/\*$/, '');
  const setFilm = (p: Partial<FilmFx>) => store.updateProject({ grade: { ...g, film: { ...film, ...p } }, docStyle: activeId ? activeId + '*' : undefined });
  const groups = ['All', 'Archive', 'True Crime', 'Cinematic', 'Retro', 'Clean'] as const;
  const list = DOC_STYLES.filter((d) => group === 'All' || d.group === group);

  return (
    <div>
      <VideoStyleSection src={src} />
      <Section title="Documentary look · every image & video">
        <p className="text-2xs text-ink-400">One click sets the colour grade, film/camera effects, frame, Ken Burns motion and transitions for the whole video. Timing and media are never changed. Hover a tile to see it move.</p>
        <Toggle checked={withCaptions} onChange={setWithCaptions} label="Also use the style's caption look" />
        <div className="flex flex-wrap gap-1">
          {groups.map((x) => (
            <button key={x} onClick={() => setGroup(x)} className={`text-2xs px-2 py-0.5 rounded-full border ${group === x ? 'border-accent text-white bg-accent-soft' : 'border-ink-600 text-ink-300 hover:text-white'}`}>{x}</button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {list.map((d) => (
            <StyleTile key={d.id} d={d} src={src} active={activeId === d.id}
              onApply={() => store.updateProject(applyDocStyle(project, d.id, { captions: withCaptions }))} />
          ))}
        </div>
        {project.docStyle?.endsWith('*') && <p className="text-2xs text-ink-400">Customised from “{DOC_STYLES.find((d) => d.id === activeId)?.name}”.</p>}
      </Section>

      <Section title="Film & camera effects" right={<Btn size="sm" onClick={() => store.updateProject({ grade: { ...g, film: { ...NO_FILM } } })}><RotateCcw size={11} /> Reset</Btn>}>
        {([
          ['scratches', 'Film scratches'], ['dust', 'Dust & hairs'], ['flicker', 'Projector flicker'], ['weave', 'Gate weave (jitter)'],
          ['lightLeak', 'Light leaks'], ['burn', 'Burnt edges'], ['glow', 'Dreamy glow'], ['vhs', 'VHS tape'], ['letterbox', 'Cinema bars'],
        ] as const).map(([k, label]) => (
          <Slider key={k} label={label} value={film[k]} min={0} max={1} step={0.05} onChange={(v) => setFilm({ [k]: v } as Partial<FilmFx>)} format={(v) => (v === 0 ? 'off' : `${Math.round(v * 100)}%`)} />
        ))}
        <Select label="Frame" value={film.frame} onChange={(v) => setFilm({ frame: v })}
          options={[{ value: 'none', label: 'None' }, { value: 'film', label: 'Film strip (sprockets)' }, { value: 'polaroid', label: 'Polaroid print' }, { value: 'tv', label: 'Old TV' }, { value: 'rounded', label: 'Rounded corners (Super 8)' }]} />
        <Select label="Camera stamp" value={film.stamp} onChange={(v) => setFilm({ stamp: v })}
          options={[{ value: 'none', label: 'None' }, { value: 'vhs-date', label: 'VHS PLAY + date' }, { value: 'cctv', label: 'CCTV camera' }, { value: 'rec', label: 'Camcorder REC' }, { value: 'archive', label: 'Archive stamp' }]} />
        {film.stamp !== 'none' && (
          <label className="block"><span className="block text-xs text-ink-200 mb-1">Stamp text</span>
            <input className="nle-input" value={film.stampText || ''} placeholder={film.stamp === 'vhs-date' ? 'JUN 14 1994' : film.stamp === 'cctv' ? 'CAM 03  LOBBY' : film.stamp === 'rec' ? 'HD 1080' : 'ARCHIVE FOOTAGE'}
              onChange={(e) => setFilm({ stampText: e.target.value })} /></label>
        )}
        <p className="text-2xs text-ink-400">Colour grade, grain and vignette are in the Color tab.</p>
      </Section>
    </div>
  );
}
