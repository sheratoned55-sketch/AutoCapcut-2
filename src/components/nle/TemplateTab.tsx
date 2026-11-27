import { useMemo, useState } from 'react';
import { Plus, Trash2, Wand2, Copy, Play } from 'lucide-react';
import { SFX_LIBRARY } from '../../lib/audiomix';
import { previewSfx } from './InspectorTabs';
import { useStore } from '../../store';
import { Easing, TemplateInstance } from '../../types';
import { TEMPLATES, templateDef, newTemplateInstance, drawTemplate } from '../../lib/templates';
import { paintVisual } from '../../lib/visuals';
import { usePlayhead, usePlayheadTime } from './playhead';
import { Btn, HoverCanvas, Section, Select, Slider, fmtTime } from '../ui';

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
export function TemplatePreview({ templateId, w = 192, h = 108 }: { templateId: string; w?: number; h?: number }) {
  const inst = useMemo(() => ({ ...newTemplateInstance(templateId, 0) }), [templateId]);
  const loop = inst.duration;
  return (
    <HoverCanvas w={w} h={h} loop={loop} still={0.5} className="w-full h-auto block rounded bg-black"
      draw={(ctx, t) => {
        ctx.drawImage(samplePhoto('a', w, h), 0, 0, w, h);
        drawTemplate(ctx, inst, Math.min(t, loop - 0.01), w, h, samplePhoto('a', w, h), samplePhoto('b', w, h));
      }} />
  );
}

const GROUP_LABEL: Record<string, string> = { Base: 'Documentary', New: 'Story', Motion: 'Motion & Callouts' };
const GROUPS = ['All', ...Array.from(new Set(TEMPLATES.map((d) => d.group)))];

export function TemplateGrid({ onPick }: { onPick: (id: string) => void }) {
  const [g, setG] = useState('All');
  const [q, setQ] = useState('');
  const list = TEMPLATES.filter((d) => (g === 'All' || d.group === g) && (!q.trim() || (d.name + ' ' + d.group).toLowerCase().includes(q.trim().toLowerCase())));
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
      {list.map((d) => (
        <button key={d.id} data-qa="tpl-add" onClick={() => onPick(d.id)} className="group text-left rounded-md border border-ink-600 hover:border-accent bg-ink-900 overflow-hidden">
          <TemplatePreview templateId={d.id} />
          <div className="flex items-center justify-between px-2 py-1.5">
            <span className="text-xs text-ink-100 truncate">{d.name}</span>
            <Plus size={12} className="text-ink-400 group-hover:text-accent shrink-0" />
          </div>
        </button>
      ))}
      {!list.length && <p className="text-2xs text-ink-400 col-span-2">No templates match.</p>}
    </div>
    </>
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

  const save = (next: TemplateInstance[]) => store.updateProject({ templateInstances: [...next].sort((a, b) => a.start - b.start) });
  const add = (templateId: string, at = ph.get()) => {
    const inst = newTemplateInstance(templateId, Math.max(0, Math.min(at, Math.max(0, total - 1))));
    save([...list, inst]);
    onSelect(inst.id);
  };
  const patch = (p: Partial<TemplateInstance>) => sel && save(list.map((t) => (t.id === sel.id ? { ...t, ...p } : t)));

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
  return (
    <div>
      {sel && def ? (
        <Section title={`Edit · ${def.name}`} right={<Btn size="sm" className="qa-done" onClick={() => onSelect(undefined)}>Done</Btn>}>
          <TemplatePreview templateId={sel.templateId} w={320} h={180} />
          {def.fields.map((f) => (
            <label key={f.key} className="block">
              <span className="block text-xs text-ink-200 mb-1">{f.label}</span>
              {f.multiline
                ? <textarea className="nle-input min-h-[60px]" value={sel.texts[f.key] ?? f.def} onChange={(e) => patch({ texts: { ...sel.texts, [f.key]: e.target.value } })} />
                : <input className="nle-input" value={sel.texts[f.key] ?? f.def} onChange={(e) => patch({ texts: { ...sel.texts, [f.key]: e.target.value } })} />}
            </label>
          ))}
          <Slider label="Start" value={sel.start} min={0} max={Math.max(1, total)} step={0.1} format={fmtTime} onChange={(v) => patch({ start: v })} />
          <Slider label="Duration" value={sel.duration} min={1} max={20} step={0.1} format={(v) => `${v.toFixed(1)}s`} onChange={(v) => patch({ duration: v })} />
          <Slider label="Animation speed" value={sel.speed} min={0.25} max={3} step={0.05} format={(v) => `${v.toFixed(2)}×`} onChange={(v) => patch({ speed: v })} />
          <div className="grid grid-cols-[1fr_auto] gap-2 items-end">
            <Select label="Sound" value={sel.sfx || 'auto'} onChange={(v) => patch({ sfx: v })}
              options={[{ value: 'auto', label: 'Auto (matching sound)' }, { value: 'none', label: 'No sound' }, ...SFX_LIBRARY.map((x) => ({ value: x.id as string, label: `${x.cat} · ${x.name}` }))]} />
            <button className="text-ink-300 hover:text-white pb-2" title="Preview sound" onClick={() => sel.sfx && sel.sfx !== 'auto' && sel.sfx !== 'none' && previewSfx(sel.sfx)}><Play size={13} /></button>
          </div>
          {!project.audioMix?.sfx?.smart && (sel.sfx || 'auto') === 'auto' && <p className="text-2xs text-ink-400">Turn on Audio → Auto sound design to hear matching template sounds.</p>}
          <Select label="Easing" value={sel.easing} onChange={(v) => patch({ easing: v as Easing })}
            options={[{ value: 'easeOut', label: 'Ease out (smooth)' }, { value: 'easeInOut', label: 'Ease in-out' }, { value: 'back', label: 'Back (overshoot)' }, { value: 'linear', label: 'Linear' }]} />
          <div className="flex gap-1.5">
            <Btn size="sm" variant="subtle" onClick={() => patch({ start: Math.max(0, Math.min(now, total - 0.5)) })}>Move to playhead</Btn>
            <Btn size="sm" variant="subtle" onClick={() => { const c = { ...sel, id: crypto.randomUUID(), start: Math.min(total, sel.start + sel.duration) }; save([...list, c]); onSelect(c.id); }}><Copy size={12} /> Duplicate</Btn>
            <Btn size="sm" variant="danger" className="ml-auto" onClick={() => { save(list.filter((t) => t.id !== sel.id)); onSelect(undefined); }}><Trash2 size={12} /></Btn>
          </div>
        </Section>
      ) : (
        <>
          <Section title="Hook builder">
            <p className="text-2xs text-ink-400">Puts a bold title card with your opening line over the first seconds — the classic YouTube hook.</p>
            <Btn size="sm" variant="subtle" onClick={buildHook} disabled={!project.processed}><Wand2 size={12} /> Build hook</Btn>
          </Section>
          {list.length > 0 && (
            <Section title={`On timeline (${list.length})`}>
              <div className="space-y-1">
                {list.map((t) => (
                  <button key={t.id} data-qa="tpl-item" onClick={() => { onSelect(t.id); ph.seek(t.start + 0.01); }}
                    className="w-full flex items-center justify-between text-xs bg-ink-900 hover:bg-ink-700 border border-ink-600 rounded px-2 py-1.5">
                    <span className="truncate text-ink-100">{templateDef(t.templateId)?.name}</span>
                    <span className="font-mono text-ink-400 text-2xs">{fmtTime(t.start)} · {t.duration.toFixed(1)}s</span>
                  </button>
                ))}
              </div>
            </Section>
          )}
          <Section title={`Templates (${TEMPLATES.length}) · click to add at playhead`}>
            <TemplateGrid onPick={(id) => add(id)} />
          </Section>
        </>
      )}
    </div>
  );
}
