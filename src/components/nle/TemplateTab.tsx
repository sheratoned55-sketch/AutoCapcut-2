import { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, Wand2, Copy, Play, ImagePlus, X, Upload, Layers, Sparkles } from 'lucide-react';
import { SFX_LIBRARY } from '../../lib/audiomix';
import { previewSfx } from './InspectorTabs';
import { useStore } from '../../store';
import { Easing, MediaItem, MyTemplate, MyTemplateLayer, Project, TemplateInstance } from '../../types';
import { projectImages, templateSlotIds, findMedia } from '../../lib/compose';
import { resolveMediaBlob } from '../EditorScreen';
import { genId } from '../../lib/fs';
import { saveBlob } from '../../lib/db';
import { TEMPLATES, templateDef, newTemplateInstance, drawTemplate } from '../../lib/templates';
import { paintVisual } from '../../lib/visuals';
import { TEMPLATE_LOOKS, TEMPLATE_ANIMS, templateLook, templateAnimName } from '../../lib/templatestyle';
import { detectMoments, pickMoments, momentToInstance, MOMENT_KINDS, Moment, MomentKind, Density } from '../../lib/detect';
import { combineInstances, instantiate, myTemplateLength } from '../../lib/mytemplates';
import { usePlayhead, usePlayheadTime } from './playhead';
import { Btn, HoverCanvas, Section, Select, Slider, fmtTime, pickFiles } from '../ui';

// Sample "photos" for previews — generated in-app, cached.
const sampleCache: Record<string, HTMLCanvasElement> = {};
export function samplePhoto(key: 'a' | 'b', w = 320, h = 180): HTMLCanvasElement {
  const k = `${key}${w}x${h}`;
  if (!sampleCache[k]) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    paintVisual(c.getContext('2d')!, w, h, key === 'a' ? 'night-city' : 'map-grid', key === 'a' ? ['London', '1888'] : ['Voyage', 'Atlantic'], '', key === 'a' ? 3 : 8);
    sampleCache[k] = c;
  }
  return sampleCache[k];
}

/** Live mini preview of a template (animates only while hovered). */
export function TemplatePreview({ templateId, w = 192, h = 108, look, anim, texts }: { templateId: string; w?: number; h?: number; look?: string; anim?: string; texts?: Record<string, string> }) {
  const inst = useMemo(() => ({ ...newTemplateInstance(templateId, 0), ...(texts ? { texts } : {}) }), [templateId, texts]);
  const loop = inst.duration;
  return (
    <HoverCanvas key={`${templateId}|${look}|${anim}`} w={w} h={h} loop={loop} still={0.5} className="w-full h-auto block rounded bg-black"
      draw={(ctx, t) => {
        ctx.drawImage(samplePhoto('a', w, h), 0, 0, w, h);
        drawTemplate(ctx, inst, Math.min(t, loop - 0.01), w, h, samplePhoto('a', w, h), samplePhoto('b', w, h), undefined, { look, anim });
      }} />
  );
}

/** Preview of a saved "My template": every layer at its offset. */
function MyTemplatePreview({ tpl, w = 320, h = 180 }: { tpl: MyTemplate; w?: number; h?: number }) {
  const insts = useMemo(() => instantiate(tpl, 0, 0), [tpl]);
  const loop = Math.max(1, myTemplateLength(tpl));
  return (
    <HoverCanvas key={tpl.layers.map((l) => l.templateId + l.offset + l.look + l.anim).join('|')} w={w} h={h} loop={loop} still={0.4} className="w-full h-auto block rounded bg-black"
      draw={(ctx, t) => {
        ctx.drawImage(samplePhoto('a', w, h), 0, 0, w, h);
        for (const i of insts) drawTemplate(ctx, i, Math.min(t, loop - 0.01), w, h, samplePhoto('a', w, h), samplePhoto('b', w, h));
      }} />
  );
}

const GROUP_LABEL: Record<string, string> = { Base: 'Documentary', New: 'Story', Motion: 'Motion & Callouts' };
const GROUPS = ['All', ...Array.from(new Set(TEMPLATES.map((d) => d.group)))];

export function TemplateGrid({ onPick, look, anim }: { onPick: (id: string) => void; look?: string; anim?: string }) {
  const [g, setG] = useState('All');
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(24);
  const list = TEMPLATES.filter((d) => (g === 'All' || d.group === g) && (!q.trim() || (d.name + ' ' + d.group).toLowerCase().includes(q.trim().toLowerCase())));
  useEffect(() => setLimit(24), [g, q]);
  return (
    <>
    <input className="nle-input py-1 text-xs mb-2" placeholder={`Search ${TEMPLATES.length} templates…`} value={q} onChange={(e) => setQ(e.target.value)} />
    <div className="flex flex-wrap gap-1 mb-2">
      {GROUPS.map((x) => (
        <button key={x} onClick={() => setG(x)} className={`text-2xs px-2 py-0.5 rounded-full border ${g === x ? 'border-accent text-white bg-accent-soft' : 'border-ink-600 text-ink-300 hover:text-white'}`}>
          {GROUP_LABEL[x] || x}{x !== 'All' ? ` ${TEMPLATES.filter((d) => d.group === x).length}` : ''}
        </button>
      ))}
    </div>
    <div className="grid grid-cols-2 gap-2">
      {list.slice(0, limit).map((d) => (
        <button key={d.id} data-qa="tpl-add" onClick={() => onPick(d.id)} className="group text-left rounded-md border border-ink-600 hover:border-accent bg-ink-900 overflow-hidden">
          <TemplatePreview templateId={d.id} look={look} anim={anim} />
          <div className="flex items-center justify-between px-2 py-1.5">
            <span className="text-xs text-ink-100 truncate">{d.name}</span>
            <Plus size={12} className="text-ink-400 group-hover:text-accent shrink-0" />
          </div>
        </button>
      ))}
      {!list.length && <p className="text-2xs text-ink-400 col-span-2">No templates match.</p>}
    </div>
    {list.length > limit && <Btn size="sm" variant="subtle" className="w-full mt-2" onClick={() => setLimit(limit + 24)}>Show more ({list.length - limit})</Btn>}
    </>
  );
}

/** 16 looks as swatches: background, accent bar and the look's own serif. */
function LookGrid({ value, onPick, compact }: { value?: string; onPick: (id: string) => void; compact?: boolean }) {
  return (
    <div className={`grid ${compact ? 'grid-cols-4' : 'grid-cols-4'} gap-1.5`} data-qa="tpl-looks">
      {TEMPLATE_LOOKS.map((l) => (
        <button key={l.id} data-qa="tpl-look" title={`${l.name} — ${l.desc}`} onClick={() => onPick(l.id)}
          className={`rounded overflow-hidden border text-left ${value === l.id ? 'border-accent ring-1 ring-accent' : 'border-ink-600 hover:border-ink-400'}`}>
          <div className="h-9 relative flex items-center px-1.5" style={{ background: l.swatch[0], filter: l.filter }}>
            <span className="absolute left-0 top-0 bottom-0 w-1" style={{ background: l.accent }} />
            <span className="text-[13px] leading-none ml-1" style={{ fontFamily: l.serif, color: '#fff' }}>Aa</span>
            <span className="text-[9px] leading-none ml-1 uppercase tracking-wider" style={{ fontFamily: l.sans, color: l.accent }}>1952</span>
          </div>
          <div className="px-1 py-0.5 text-[10px] text-ink-200 truncate bg-ink-900">{l.name}</div>
        </button>
      ))}
    </div>
  );
}

function AnimChips({ value, onPick }: { value?: string; onPick: (id: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1" data-qa="tpl-anims">
      {TEMPLATE_ANIMS.map((a) => (
        <button key={a.id} data-qa="tpl-anim" title={a.desc} onClick={() => onPick(a.id)}
          className={`text-2xs px-2 py-0.5 rounded-full border ${value === a.id ? 'border-accent text-white bg-accent-soft' : 'border-ink-600 text-ink-300 hover:text-white'}`}>{a.name}</button>
      ))}
    </div>
  );
}

export function TemplateTab({ selectedId, onSelect }: { selectedId?: string; onSelect: (id?: string) => void }) {
  const store = useStore();
  const project = store.currentProject!;
  const ph = usePlayhead();
  const [now] = usePlayheadTime(4);
  const list = project.templateInstances || [];
  const sel = list.find((t) => t.id === selectedId) || null;
  const total = project.audioDuration || 0;
  const tl = project.templateLook || {};
  const myTemplates = store.settings?.myTemplates || [];

  const save = (next: TemplateInstance[]) => store.updateProject({ templateInstances: [...next].sort((a, b) => a.start - b.start) });
  const add = (templateId: string, at = ph.get()) => {
    const inst = newTemplateInstance(templateId, Math.max(0, Math.min(at, Math.max(0, total - 1))));
    save([...list, inst]);
    onSelect(inst.id);
  };
  const patch = (p: Partial<TemplateInstance>) => sel && save(list.map((t) => (t.id === sel.id ? { ...t, ...p } : t)));
  const setLook = (p: { look?: string; anim?: string }) => store.updateProject({ templateLook: { ...tl, ...p, locked: true } });

  // ── bulk select on the "On timeline" list ──
  const [checked, setChecked] = useState<Set<string>>(new Set());
  useEffect(() => setChecked((c) => new Set([...c].filter((id) => list.some((t) => t.id === id)))), [list]);
  const toggle = (id: string) => setChecked((c) => { const n = new Set(c); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const deleteChecked = () => { save(list.filter((t) => !checked.has(t.id))); setChecked(new Set()); };
  const [comboName, setComboName] = useState('');
  const saveCombo = async () => {
    const insts = list.filter((t) => checked.has(t.id));
    if (!insts.length) return;
    const tpl = combineInstances(insts, comboName || `My template ${myTemplates.length + 1}`);
    await store.saveSettings({ ...(store.settings || { draftsRootPath: '', username: '' }), myTemplates: [...myTemplates, tpl] });
    setComboName(''); setChecked(new Set());
  };
  const writeMy = (next: MyTemplate[]) => store.saveSettings({ ...(store.settings || { draftsRootPath: '', username: '' }), myTemplates: next });
  const [editMy, setEditMy] = useState<string | null>(null);

  // ── auto-detect ──
  const [kinds, setKinds] = useState<MomentKind[]>(MOMENT_KINDS.map((k) => k.id));
  const [density, setDensity] = useState<Density>('normal');
  const [found, setFound] = useState<Moment[] | null>(null);
  const [keep, setKeep] = useState<Set<string>>(new Set());
  const find = () => {
    const m = pickMoments(project, detectMoments(project, { kinds }), density);
    setFound(m); setKeep(new Set(m.map((x) => x.id)));
  };
  const addFound = () => {
    if (!found) return;
    const explorer = (project.templateLook?.look || '') === 'explorer';
    const fresh = found.filter((m) => keep.has(m.id)).map((m) => momentToInstance(m, explorer));
    save([...list.filter((t) => !t.detected), ...fresh]);
    setFound(null);
  };
  const detectedCount = list.filter((t) => t.detected).length;

  // Hook builder: a Title Card over the first seconds using the opening line.
  const buildHook = () => {
    const words = (project.transcript || []).slice(0, 40).map((w) => w.word.trim());
    let line = words.join(' ');
    const stop = line.search(/[.!?]/);
    if (stop > 10) line = line.slice(0, stop + 1);
    if (!line) line = project.segments[0]?.text || project.name;
    const hook = line.split(/\s+/).slice(0, 9).join(' ').toUpperCase();
    const inst = newTemplateInstance('title-card', 0);
    inst.texts = { title: hook, sub: project.name };
    inst.duration = 3.5;
    save([...list, inst]);
    onSelect(inst.id);
  };

  const def = sel ? templateDef(sel.templateId) : null;
  const lookOpts = [{ value: '', label: `Project look (${templateLook(tl.look).name})` }, ...TEMPLATE_LOOKS.map((l) => ({ value: l.id, label: l.name }))];
  const animOpts = [{ value: '', label: `Project animation (${templateAnimName(tl.anim)})` }, ...TEMPLATE_ANIMS.map((a) => ({ value: a.id, label: a.name }))];
  return (
    <div>
      {sel && def && (
        <Section title={`Edit · ${def.name}`} right={<Btn size="sm" className="qa-done" onClick={() => onSelect(undefined)}>Done</Btn>}>
          <TemplatePreview templateId={sel.templateId} w={320} h={180} look={sel.look || tl.look} anim={sel.anim || tl.anim} texts={sel.texts} />
          <p className="text-2xs text-ink-500 -mt-1">Hover the preview to play it.</p>
          {def.fields.map((f) => (
            <label key={f.key} className="block">
              <span className="block text-xs text-ink-200 mb-1">{f.label}</span>
              {f.multiline
                ? <textarea className="nle-input min-h-[60px]" value={sel.texts[f.key] ?? f.def} onChange={(e) => patch({ texts: { ...sel.texts, [f.key]: e.target.value } })} />
                : <input className="nle-input" value={sel.texts[f.key] ?? f.def} onChange={(e) => patch({ texts: { ...sel.texts, [f.key]: e.target.value } })} />}
            </label>
          ))}
          {(def.photos || 0) > 0 && <ImageSlots project={project} inst={sel} n={def.photos!} onChange={(images) => patch({ images })} />}
          <div className="grid grid-cols-2 gap-2" data-qa="tpl-inst-style">
            <Select label="Look" value={sel.look || ''} onChange={(v) => patch({ look: v || undefined })} options={lookOpts} />
            <Select label="Animation" value={sel.anim || ''} onChange={(v) => patch({ anim: v || undefined })} options={animOpts} />
          </div>
          <Slider label="Start" value={sel.start} min={0} max={Math.max(1, total)} step={0.1} format={fmtTime} onChange={(v) => patch({ start: v })} />
          <Slider label="Duration" value={sel.duration} min={1} max={20} step={0.1} format={(v) => `${v.toFixed(1)}s`} onChange={(v) => patch({ duration: v })} />
          <Slider label="Animation speed" value={sel.speed} min={0.25} max={3} step={0.05} format={(v) => `${v.toFixed(2)}×`} onChange={(v) => patch({ speed: v })} />
          <div className="grid grid-cols-[1fr_auto] gap-2 items-end">
            <Select label="Sound" value={sel.sfx || 'auto'} onChange={(v) => patch({ sfx: v })}
              options={[{ value: 'auto', label: 'Auto (matching sound)' }, { value: 'none', label: 'No sound' }, ...SFX_LIBRARY.map((x) => ({ value: x.id as string, label: `${x.cat} · ${x.name}` }))]} />
            <button className="text-ink-300 hover:text-white pb-2" title="Preview sound" onClick={() => sel.sfx && sel.sfx !== 'auto' && sel.sfx !== 'none' && previewSfx(sel.sfx)}><Play size={13} /></button>
          </div>
          {!project.audioMix?.sfx?.smart && (sel.sfx || 'auto') === 'auto' && <p className="text-2xs text-ink-400">Turn on Audio → Auto sound design to hear matching template sounds.</p>}
          <Select label="Easing (template’s own animation)" value={sel.easing} onChange={(v) => patch({ easing: v as Easing })}
            options={[{ value: 'easeOut', label: 'Ease out (smooth)' }, { value: 'easeInOut', label: 'Ease in-out' }, { value: 'back', label: 'Back (overshoot)' }, { value: 'linear', label: 'Linear' }]} />
          <div className="flex gap-1.5">
            <Btn size="sm" variant="subtle" onClick={() => patch({ start: Math.max(0, Math.min(now, total - 0.5)) })}>Move to playhead</Btn>
            <Btn size="sm" variant="subtle" onClick={() => { const c = { ...sel, id: crypto.randomUUID(), start: Math.min(total, sel.start + sel.duration) }; save([...list, c]); onSelect(c.id); }}><Copy size={12} /> Duplicate</Btn>
            <Btn size="sm" variant="danger" className="ml-auto" onClick={() => { save(list.filter((t) => t.id !== sel.id)); onSelect(undefined); }}><Trash2 size={12} /></Btn>
          </div>
        </Section>
      )}
      {/* kept mounted while a template is being edited: no re-building 100+ previews, place in the list kept */}
      <div style={sel && def ? { display: 'none' } : undefined}>
          <Section title="Look & animation · all templates">
            <div data-qa="tpl-style-section" className="space-y-2">
              <TemplatePreview templateId="doc-name-title" w={320} h={180} look={tl.look} anim={tl.anim} />
              <p className="text-2xs text-ink-500 -mt-1">Hover the preview to see the animation.</p>
              <span className="block text-xs text-ink-200">Look — colours & fonts ({TEMPLATE_LOOKS.length})</span>
              <LookGrid value={tl.look || 'original'} onPick={(id) => setLook({ look: id })} />
              <span className="block text-xs text-ink-200 pt-1">Animation — in & out ({TEMPLATE_ANIMS.length})</span>
              <AnimChips value={tl.anim || 'builtin'} onPick={(id) => setLook({ anim: id })} />
              <p className="text-2xs text-ink-400">Used by every template on the timeline. A template you set yourself (click it → Look / Animation) keeps its own.
                {tl.locked ? ' Applying a video style keeps this choice.' : ' Applying a video style sets its own look until you pick one here.'}</p>
              <div className="flex gap-1.5 flex-wrap">
                {tl.locked && <Btn size="sm" variant="subtle" onClick={() => store.updateProject({ templateLook: { ...tl, locked: false } })}>Let video styles choose</Btn>}
                {list.some((t) => t.look || t.anim) && <Btn size="sm" variant="subtle" onClick={() => save(list.map((t) => ({ ...t, look: undefined, anim: undefined })))}>Use this on every template</Btn>}
              </div>
            </div>
          </Section>

          <Section title="Auto-detect important moments">
            <div data-qa="detect-section" className="space-y-2">
              <p className="text-2xs text-ink-400">Reads your script / transcript and suggests a documentary template for each important moment. You choose which ones to add. Timing and images are not changed.</p>
              <div className="grid grid-cols-2 gap-x-2 gap-y-1">
                {MOMENT_KINDS.map((k) => (
                  <label key={k.id} className="flex items-center gap-1.5 text-2xs text-ink-200 cursor-pointer" title={k.desc}>
                    <input type="checkbox" className="accent-[#7c5cff]" checked={kinds.includes(k.id)} onChange={(e) => setKinds(e.target.checked ? [...kinds, k.id] : kinds.filter((x) => x !== k.id))} />
                    {k.name}
                  </label>
                ))}
              </div>
              <Select label="How many" value={density} onChange={(v) => setDensity(v as Density)}
                options={[{ value: 'light', label: 'Light — about one every 16 s' }, { value: 'normal', label: 'Normal — about one every 7 s' }, { value: 'rich', label: 'Rich — about one every 4 s' }]} />
              <div className="flex gap-1.5">
                <Btn size="sm" variant="primary" data-qa="detect-find" onClick={find} disabled={!project.segments.length && !(project.transcript || []).length}><Sparkles size={12} /> Find moments</Btn>
                {detectedCount > 0 && <Btn size="sm" variant="subtle" onClick={() => save(list.filter((t) => !t.detected))}><Trash2 size={12} /> Remove {detectedCount} detected</Btn>}
              </div>
              {found && (
                <div className="rounded border border-ink-600 bg-ink-900 p-1.5 space-y-1" data-qa="detect-results">
                  {!found.length && <p className="text-2xs text-ink-400">Nothing found with these settings.</p>}
                  {found.map((m) => (
                    <label key={m.id} className="flex items-start gap-1.5 text-2xs cursor-pointer" data-qa="detect-item">
                      <input type="checkbox" className="accent-[#7c5cff] mt-0.5" checked={keep.has(m.id)} onChange={() => setKeep((k) => { const n = new Set(k); if (n.has(m.id)) n.delete(m.id); else n.add(m.id); return n; })} />
                      <span className="font-mono text-ink-400 w-10 shrink-0">{fmtTime(m.start)}</span>
                      <span className="text-teal-300 w-16 shrink-0">{MOMENT_KINDS.find((k) => k.id === m.kind)?.name.split(' ')[0]}</span>
                      <span className="text-ink-100 flex-1 truncate" title={m.sentence}>{m.value}</span>
                    </label>
                  ))}
                  {found.length > 0 && (
                    <div className="flex gap-1.5 pt-1">
                      <Btn size="sm" variant="primary" data-qa="detect-add" onClick={addFound}><Plus size={12} /> Add {keep.size} template{keep.size === 1 ? '' : 's'}</Btn>
                      <Btn size="sm" onClick={() => setFound(null)}>Cancel</Btn>
                    </div>
                  )}
                  {found.length > 0 && detectedCount > 0 && <p className="text-2xs text-ink-500">Adding replaces the {detectedCount} detected template(s) already on the timeline.</p>}
                </div>
              )}
            </div>
          </Section>

          <Section title={`My templates (${myTemplates.length})`}>
            <div data-qa="my-templates" className="space-y-2">
              {!myTemplates.length && <p className="text-2xs text-ink-400">Make your own: put templates on the timeline (for example a Date Slate + Location Line + Source Credit), tick them in “On timeline” below and press <b className="text-ink-200">Combine</b>. Saved on this PC for every project.</p>}
              {myTemplates.map((m) => (
                <div key={m.id} className="rounded border border-ink-600 bg-ink-900 overflow-hidden" data-qa="my-tpl">
                  <MyTemplatePreview tpl={m} />
                  <div className="flex items-center gap-1 px-2 py-1.5">
                    <span className="text-xs text-ink-100 truncate flex-1">{m.name} <span className="text-ink-500">· {m.layers.length} layers · {myTemplateLength(m).toFixed(1)}s</span></span>
                    <Btn size="sm" variant="primary" data-qa="my-tpl-add" onClick={() => save([...list, ...instantiate(m, Math.max(0, Math.min(ph.get(), Math.max(0, total - 1))), total)])}><Plus size={11} /> Add</Btn>
                    <Btn size="sm" variant="subtle" onClick={() => setEditMy(editMy === m.id ? null : m.id)}>Edit</Btn>
                    <button className="text-ink-400 hover:text-red-400 p-1" data-qa="my-tpl-del" title="Delete this template" onClick={() => writeMy(myTemplates.filter((x) => x.id !== m.id))}><Trash2 size={12} /></button>
                  </div>
                  {editMy === m.id && <MyTemplateEditor tpl={m} onChange={(t) => writeMy(myTemplates.map((x) => (x.id === t.id ? t : x)))} />}
                </div>
              ))}
            </div>
          </Section>

          <Section title="Hook builder">
            <p className="text-2xs text-ink-400">Puts a bold title card with your opening line over the first seconds — the classic YouTube hook.</p>
            <Btn size="sm" variant="subtle" onClick={buildHook} disabled={!project.processed}><Wand2 size={12} /> Build hook</Btn>
          </Section>
          {list.length > 0 && (
            <Section title={`On timeline (${list.length})`}>
              <div data-qa="tpl-bulk" className="space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap text-2xs">
                  <span className="text-white" data-qa="tpl-checked">{checked.size} ticked</span>
                  <button className="text-blue-400 hover:text-blue-300" onClick={() => setChecked(new Set(list.map((t) => t.id)))}>All</button>
                  <button className="text-blue-400 hover:text-blue-300" onClick={() => setChecked(new Set(list.filter((t) => t.auto).map((t) => t.id)))}>From style</button>
                  <button className="text-blue-400 hover:text-blue-300" onClick={() => setChecked(new Set(list.filter((t) => t.detected).map((t) => t.id)))}>Detected</button>
                  <button className="text-ink-300 hover:text-white" onClick={() => setChecked(new Set())}>None</button>
                </div>
                {checked.size > 0 && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Btn size="sm" variant="danger" data-qa="tpl-del-checked" onClick={deleteChecked}><Trash2 size={11} /> Delete {checked.size}</Btn>
                    <input className="nle-input py-1 text-xs flex-1 min-w-[90px]" placeholder="Name for your template" value={comboName} onChange={(e) => setComboName(e.target.value)} data-qa="tpl-combo-name" />
                    <Btn size="sm" variant="primary" data-qa="tpl-combine" onClick={saveCombo}><Layers size={11} /> Combine → My template</Btn>
                  </div>
                )}
                <div className="space-y-1">
                  {list.map((t) => (
                    <div key={t.id} className={`flex items-center gap-1.5 text-xs bg-ink-900 border rounded px-1.5 py-1 ${checked.has(t.id) ? 'border-accent' : 'border-ink-600'}`}>
                      <input type="checkbox" data-qa="tpl-check" className="accent-[#7c5cff]" checked={checked.has(t.id)} onChange={() => toggle(t.id)} />
                      <button data-qa="tpl-item" onClick={() => { onSelect(t.id); ph.seek(t.start + 0.01); }} className="flex-1 flex items-center justify-between min-w-0 hover:text-white">
                        <span className="truncate text-ink-100">{templateDef(t.templateId)?.name}{t.detected ? <span className="text-teal-400"> · detected</span> : t.auto ? <span className="text-ink-500"> · style</span> : null}</span>
                        <span className="font-mono text-ink-400 text-2xs shrink-0 ml-1">{fmtTime(t.start)} · {t.duration.toFixed(1)}s</span>
                      </button>
                    </div>
                  ))}
                </div>
                <p className="text-2xs text-ink-500">Tip: on the timeline, Ctrl/Shift+click several items and press Delete.</p>
              </div>
            </Section>
          )}
          <Section title={`Templates (${TEMPLATES.length}) · click to add at playhead`}>
            <TemplateGrid onPick={(id) => add(id)} look={tl.look} anim={tl.anim} />
          </Section>
      </div>
    </div>
  );
}

/** Edit a saved template: name, and each layer's start, length, look and animation; add or remove layers. */
function MyTemplateEditor({ tpl, onChange }: { tpl: MyTemplate; onChange: (t: MyTemplate) => void }) {
  const [addId, setAddId] = useState('doc-source');
  const setLayer = (i: number, p: Partial<MyTemplateLayer>) => onChange({ ...tpl, layers: tpl.layers.map((l, k) => (k === i ? { ...l, ...p } : l)) });
  return (
    <div className="border-t border-ink-700 p-2 space-y-2" data-qa="my-tpl-editor">
      <input className="nle-input py-1 text-xs" value={tpl.name} onChange={(e) => onChange({ ...tpl, name: e.target.value })} />
      {tpl.layers.map((l, i) => (
        <div key={i} className="rounded border border-ink-700 p-1.5 space-y-1">
          <div className="flex items-center gap-1">
            <span className="text-2xs text-white flex-1 truncate">{i + 1}. {templateDef(l.templateId)?.name || l.templateId}</span>
            <button className="text-ink-400 hover:text-red-400" title="Remove layer" onClick={() => onChange({ ...tpl, layers: tpl.layers.filter((_, k) => k !== i) })}><X size={11} /></button>
          </div>
          <div className="grid grid-cols-2 gap-1">
            <label className="text-2xs text-ink-300">Starts at (s)<input type="number" step="0.1" min="0" className="nle-input py-0.5 text-xs" value={Math.round(l.offset * 100) / 100} onChange={(e) => setLayer(i, { offset: Math.max(0, parseFloat(e.target.value) || 0) })} /></label>
            <label className="text-2xs text-ink-300">Length (s)<input type="number" step="0.1" min="1" className="nle-input py-0.5 text-xs" value={Math.round(l.duration * 100) / 100} onChange={(e) => setLayer(i, { duration: Math.max(1, parseFloat(e.target.value) || 1) })} /></label>
            <select className="nle-input py-0.5 text-xs" value={l.look || ''} onChange={(e) => setLayer(i, { look: e.target.value || undefined })}>
              <option value="">Project look</option>{TEMPLATE_LOOKS.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
            <select className="nle-input py-0.5 text-xs" value={l.anim || ''} onChange={(e) => setLayer(i, { anim: e.target.value || undefined })}>
              <option value="">Project animation</option>{TEMPLATE_ANIMS.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </div>
        </div>
      ))}
      <div className="flex gap-1">
        <select className="nle-input py-0.5 text-xs flex-1" value={addId} onChange={(e) => setAddId(e.target.value)}>
          {TEMPLATES.map((d) => <option key={d.id} value={d.id}>{d.group} · {d.name}</option>)}
        </select>
        <Btn size="sm" variant="subtle" onClick={() => {
          const d = templateDef(addId)!;
          const texts: Record<string, string> = {}; d.fields.forEach((f) => { texts[f.key] = f.def; });
          onChange({ ...tpl, layers: [...tpl.layers, { templateId: addId, offset: 0, duration: d.defaultDuration, texts, speed: 1, easing: 'easeOut' }] });
        }}><Plus size={11} /> Layer</Btn>
      </div>
      <p className="text-2xs text-ink-500">Texts are the ones you typed when you combined; edit them on the timeline after adding.</p>
    </div>
  );
}

/** Object URLs for image thumbnails (project media or uploaded "blob:" refs), revoked on unmount. */
function useThumbs(project: Project, ids: string[]): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const key = ids.join('|');
  useEffect(() => {
    let alive = true; const made: string[] = [];
    (async () => {
      const out: Record<string, string> = {};
      for (const id of ids) {
        if (!id) continue;
        try {
          let blob: Blob | null = null;
          if (id.startsWith('blob:')) { const { getBlob } = await import('../../lib/db'); blob = (await getBlob(id.slice(5))) || null; }
          else { const m = findMedia(project, id); if (m) blob = await resolveMediaBlob(project, m); }
          if (blob) { const u = URL.createObjectURL(blob); made.push(u); out[id] = u; }
        } catch { /* skip */ }
        if (!alive) break;
      }
      if (alive) setUrls(out);
    })();
    return () => { alive = false; made.forEach((u) => URL.revokeObjectURL(u)); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, project.id]);
  return urls;
}

/** Choose which images go into each photo slot of a template. */
function ImageSlots({ project, inst, n, onChange }: { project: Project; inst: TemplateInstance; n: number; onChange: (images: string[]) => void }) {
  const [open, setOpen] = useState<number | null>(null);
  const resolved = templateSlotIds(project, inst);
  const pool: MediaItem[] = useMemo(() => projectImages(project), [project]);
  const thumbIds = useMemo(() => [...new Set([...resolved, ...(open !== null ? pool.slice(0, 60).map((m) => m.id) : [])])], [resolved.join('|'), open, pool]);
  const urls = useThumbs(project, thumbIds);
  const set = (i: number, ref: string) => { const next = Array.from({ length: n }, (_, k) => inst.images?.[k] || ''); next[i] = ref; onChange(next); setOpen(null); };
  const upload = async (i: number) => {
    const [file] = await pickFiles('image/*', false);
    if (!file) return;
    const id = 'tplimg_' + genId();
    await saveBlob(id, file);
    set(i, 'blob:' + id);
  };
  return (
    <div data-qa="tpl-slots" className="space-y-1.5">
      <span className="block text-xs text-ink-200">Images in this template ({n})</span>
      <div className="grid grid-cols-4 gap-1.5">
        {Array.from({ length: n }, (_, i) => {
          const picked = inst.images?.[i];
          const id = resolved[i];
          return (
            <div key={i} className={`relative rounded border ${open === i ? 'border-accent' : 'border-ink-600'} bg-ink-900 overflow-hidden`}>
              <button data-qa="tpl-slot" onClick={() => setOpen(open === i ? null : i)} className="block w-full aspect-video" title="Choose image">
                {id && urls[id] ? <img src={urls[id]} alt="" className="w-full h-full object-cover" /> : <span className="flex items-center justify-center h-full text-ink-400"><ImagePlus size={14} /></span>}
              </button>
              <span className="absolute left-0.5 top-0.5 text-[9px] px-1 rounded bg-black/70 text-white">{i + 1}{picked ? '' : ' · auto'}</span>
              {picked && <button title="Back to automatic" onClick={() => set(i, '')} className="absolute right-0.5 top-0.5 bg-black/70 rounded p-0.5 text-ink-200 hover:text-red-400"><X size={10} /></button>}
            </div>
          );
        })}
      </div>
      {open !== null && (
        <div data-qa="tpl-slot-picker" className="rounded border border-ink-600 bg-ink-900 p-1.5 space-y-1.5">
          <div className="flex items-center gap-1.5">
            <span className="text-2xs text-ink-300 flex-1">Choose image for slot {open + 1}</span>
            <Btn size="sm" variant="subtle" onClick={() => upload(open)}><Upload size={11} /> Upload</Btn>
            <Btn size="sm" onClick={() => set(open, '')}>Auto</Btn>
          </div>
          <div className="grid grid-cols-4 gap-1 max-h-48 overflow-y-auto">
            {pool.slice(0, 60).map((m) => (
              <button key={m.id} data-qa="tpl-slot-option" onClick={() => set(open, m.id)} title={m.name} className={`aspect-video rounded overflow-hidden border ${resolved[open] === m.id ? 'border-accent' : 'border-transparent hover:border-ink-400'}`}>
                {urls[m.id] ? <img src={urls[m.id]} alt="" className="w-full h-full object-cover" /> : <span className="block w-full h-full bg-ink-800" />}
              </button>
            ))}
            {!pool.length && <p className="col-span-4 text-2xs text-ink-400">No images in this project yet — use Upload.</p>}
          </div>
        </div>
      )}
      <p className="text-2xs text-ink-400">“auto” = the image under the template, then the next ones. Pick any image from your project or upload a new one.</p>
    </div>
  );
}
