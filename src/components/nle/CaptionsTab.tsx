import { useMemo, useState } from 'react';
import { Save, Trash2, Plus, Download, X, Replace } from 'lucide-react';
import { useStore } from '../../store';
import { CaptionSettings, CaptionStyleDef } from '../../types';
import { CAPTION_STYLES, FONT_CHOICES, DEFAULT_CAPTIONS, buildCaptionLines, drawCaptions, resolveCaptionStyle, linesToSrt, CapLine } from '../../lib/captions';
import { composeProject } from '../../lib/compose';
import { samplePhoto } from './TemplateTab';
import { usePlayhead, usePlayheadTime } from './playhead';
import { Btn, HoverCanvas, Section, Select, Slider, Toggle, downloadText, fmtTime } from '../ui';

const SAMPLE: CapLine[] = (() => {
  const words = 'The police found the hidden money in 1974'.split(' ');
  const out: CapLine[] = [];
  for (let k = 0; k < 2; k++) {
    const ws = words.slice(k * 4, k * 4 + (k ? 5 : 4)).map((w, i) => ({ text: w, start: k * 1.6 + i * 0.36, end: k * 1.6 + (i + 1) * 0.36, key: /police|hidden|money|1974/i.test(w) }));
    out.push({ index: k, start: ws[0].start, end: ws[ws.length - 1].end + 0.2, words: ws, text: ws.map((w) => w.text).join(' ') });
  }
  return out;
})();

function StyleTile({ style, active, onClick }: { style: CaptionStyleDef; active: boolean; onClick: () => void }) {
  return (
    <button data-qa="cap-style" onClick={onClick} className={`text-left rounded-md overflow-hidden border ${active ? 'border-accent ring-1 ring-accent' : 'border-ink-600 hover:border-ink-400'} bg-ink-900`}>
      <HoverCanvas w={192} h={108} loop={3.4} still={0.32} className="w-full h-auto block"
        draw={(ctx, t) => {
          ctx.drawImage(samplePhoto('a', 192, 108), 0, 0);
          ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(0, 0, 192, 108);
          drawCaptions(ctx, Math.min(t, 3.3), SAMPLE, { ...style, maxWords: 5 }, 192, 108, true);
        }} />
      <div className="px-2 py-1 text-2xs text-ink-200 truncate">{style.name}</div>
    </button>
  );
}

export function CaptionsTab() {
  const store = useStore();
  const project = store.currentProject!;
  const ph = usePlayhead();
  const [now] = usePlayheadTime(4);
  const c: CaptionSettings = { ...DEFAULT_CAPTIONS, ...(project.captions || {}) };
  const presets = store.settings?.captionPresets || [];
  const style = resolveCaptionStyle(c, presets);
  const [find, setFind] = useState('');
  const [repl, setRepl] = useState('');
  const [presetName, setPresetName] = useState('');
  const [editing, setEditing] = useState(false);
  const [lineFilter, setLineFilter] = useState('');

  const set = (p: Partial<CaptionSettings>) => store.updateProject({ captions: { ...c, ...p } });
  const ov = (p: Partial<CaptionStyleDef>) => set({ overrides: { ...(c.overrides || {}), ...p } });
  const lines = useMemo(() => buildCaptionLines(project.transcript || [], project.segments || [], style.maxWords, c),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [project.transcript, project.segments, style.maxWords, c.edits, c.replacements]);

  const matches = useMemo(() => {
    if (!find.trim()) return 0;
    const re = new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    return lines.reduce((n, l) => n + (l.text.match(re)?.length || 0), 0);
  }, [find, lines]);

  const visibleLines = useMemo(() => {
    const f = lineFilter.trim().toLowerCase();
    if (f) return lines.filter((l) => l.text.toLowerCase().includes(f)).slice(0, 60);
    const i = Math.max(0, lines.findIndex((l) => l.end > now) - 3);
    return lines.slice(i, i + 25);
  }, [lines, lineFilter, now]);

  const exportSrt = () => {
    const comp = composeProject(project, presets);
    const safe = project.name.replace(/[^a-zA-Z0-9 _-]/g, '').trim() || 'captions';
    downloadText(`${safe}.srt`, linesToSrt(comp.captionLines, (t) => comp.remap.srcToOut(t)), 'application/x-subrip');
  };

  const noWords = !project.transcript?.length;
  return (
    <div>
      <Section title="Captions">
        <Toggle checked={c.enabled} onChange={(v) => set({ enabled: v })} label="Show captions" hint="Burned into the export; built from your transcript's own word timings" />
        <Toggle checked={c.animate !== false} onChange={(v) => set({ animate: v })} label="Animate captions" />
        {noWords && (
          <div data-qa="cap-nowords" className="rounded border border-amber-500/40 bg-amber-500/10 p-2 space-y-1.5">
            <p className="text-2xs text-amber-200">
              {lines.length
                ? 'No word timings from your voiceover yet — captions use the script text spread evenly. Transcribe for exact word-by-word timing:'
                : 'No captions: transcription was skipped or failed, and there is no script text. Transcribe your voiceover to create them:'}
            </p>
            {store.captionJob ? (
              <div className="space-y-1">
                <p className="text-2xs text-ink-200">{store.captionJob.message}</p>
                <div className="h-1 rounded bg-ink-700 overflow-hidden"><div className="h-full bg-accent" style={{ width: `${Math.round(store.captionJob.progress * 100)}%` }} /></div>
                <Btn size="sm" onClick={store.skipTranscription}>Stop</Btn>
              </div>
            ) : (
              <span data-qa="cap-transcribe"><Btn size="sm" variant="primary" onClick={() => store.transcribeForCaptions()}>Transcribe for captions</Btn></span>
            )}
            <p className="text-2xs text-ink-400">Only adds words for captions — your segments, images and timing stay exactly as they are.</p>
          </div>
        )}
        {!c.enabled && lines.length > 0 && <p className="text-2xs text-amber-300">Captions are ready but switched off — turn on “Show captions”.</p>}
        <div className="flex gap-1.5">
          <Btn size="sm" variant="subtle" onClick={exportSrt} disabled={!lines.length}><Download size={12} /> Export SRT</Btn>
          <span className="text-2xs text-ink-400 self-center">{lines.length} lines</span>
        </div>
      </Section>

      <Section title="Style presets (hover to preview)">
        <div className="grid grid-cols-2 gap-1.5">
          {CAPTION_STYLES.map((s) => <StyleTile key={s.id} style={s} active={c.styleId === s.id} onClick={() => set({ styleId: s.id, overrides: undefined })} />)}
        </div>
        {presets.length > 0 && (
          <>
            <h5 className="nle-label pt-1">My presets</h5>
            <div className="grid grid-cols-2 gap-1.5">
              {presets.map((s) => (
                <div key={s.id} className="relative">
                  <StyleTile style={s} active={c.styleId === s.id} onClick={() => set({ styleId: s.id, overrides: undefined })} />
                  <button title="Delete preset" onClick={() => store.deleteCaptionPreset(s.id)} className="absolute top-1 right-1 bg-black/70 rounded p-0.5 text-ink-200 hover:text-red-400"><X size={11} /></button>
                </div>
              ))}
            </div>
          </>
        )}
      </Section>

      <Section title="Custom style" right={<Btn size="sm" onClick={() => setEditing(!editing)}>{editing ? 'Hide' : 'Edit'}</Btn>}>
        {editing ? (
          <>
            <Select label="Font" value={style.font} options={FONT_CHOICES} onChange={(v) => ov({ font: v })} />
            <Slider label="Size" value={style.size} min={0.025} max={0.14} step={0.001} format={(v) => `${Math.round(v * 1000)}`} onChange={(v) => ov({ size: v })} />
            <div className="grid grid-cols-3 gap-2">
              {([['color', 'Text'], ['highlight', 'Highlight'], ['stroke', 'Stroke']] as const).map(([k, l]) => (
                <label key={k} className="block text-2xs text-ink-300">{l}
                  <input type="color" value={(style as any)[k]?.startsWith('#') ? (style as any)[k] : '#ffffff'} onChange={(e) => ov({ [k]: e.target.value } as any)} className="block w-full h-7 bg-transparent rounded cursor-pointer" />
                </label>
              ))}
            </div>
            <Slider label="Stroke width" value={style.strokeWidth} min={0} max={0.25} step={0.005} onChange={(v) => ov({ strokeWidth: v })} />
            <Select label="Background" value={style.bg} onChange={(v) => ov({ bg: v as CaptionStyleDef['bg'] })}
              options={[{ value: 'none', label: 'None' }, { value: 'box', label: 'Box' }, { value: 'pill', label: 'Pill' }, { value: 'word', label: 'Behind active word' }]} />
            {style.bg !== 'none' && (
              <label className="block text-2xs text-ink-300">Background colour
                <input type="color" value={style.bgColor.startsWith('#') ? style.bgColor : '#000000'} onChange={(e) => ov({ bgColor: e.target.value })} className="block w-full h-7 bg-transparent rounded cursor-pointer" />
              </label>
            )}
            <Select label="Position" value={style.position} onChange={(v) => ov({ position: v as CaptionStyleDef['position'] })}
              options={[{ value: 'bottom', label: 'Bottom' }, { value: 'center', label: 'Center' }, { value: 'top', label: 'Top' }]} />
            <Slider label="Max words per line" value={style.maxWords} min={1} max={12} step={1} format={(v) => String(v)} onChange={(v) => ov({ maxWords: Math.round(v) })} />
            <Select label="Animation" value={style.anim} onChange={(v) => ov({ anim: v as CaptionStyleDef['anim'] })}
              options={['none', 'karaoke', 'word-pop', 'pop', 'bounce', 'fade', 'typewriter', 'glitch', 'ticker'].map((a) => ({ value: a as CaptionStyleDef['anim'], label: a }))} />
            <Toggle checked={style.uppercase} onChange={(v) => ov({ uppercase: v })} label="UPPERCASE" />
            <Toggle checked={!!style.keywordColor} onChange={(v) => ov({ keywordColor: v ? '#ffd84d' : undefined })} label="Colour keywords" />
            <Toggle checked={!!style.emoji} onChange={(v) => ov({ emoji: v })} label="Auto emoji" />
            <div className="flex gap-1.5">
              <input className="nle-input" placeholder="Preset name" value={presetName} onChange={(e) => setPresetName(e.target.value)} />
              <Btn size="sm" variant="primary" onClick={() => { store.saveCaptionPreset({ ...style, id: '', name: presetName.trim() || `${style.name} (custom)` }); setPresetName(''); }}><Save size={12} /> Save</Btn>
            </div>
            {c.overrides && <Btn size="sm" onClick={() => set({ overrides: undefined })}>Reset to preset</Btn>}
          </>
        ) : <p className="text-2xs text-ink-400">Font, size, colours, stroke, background, position, words per line and animation — then save as your own preset.</p>}
      </Section>

      <Section title="Find & replace (all captions)">
        <div className="grid grid-cols-2 gap-1.5">
          <input className="nle-input" placeholder="Find" value={find} onChange={(e) => setFind(e.target.value)} />
          <input className="nle-input" placeholder="Replace with" value={repl} onChange={(e) => setRepl(e.target.value)} />
        </div>
        <div className="flex items-center gap-2">
          <Btn size="sm" variant="subtle" disabled={!find.trim()} onClick={() => { set({ replacements: [...(c.replacements || []), { find: find.trim(), replace: repl }] }); setFind(''); setRepl(''); }}><Replace size={12} /> Replace all</Btn>
          {find.trim() && <span className="text-2xs text-ink-400">{matches} match{matches === 1 ? '' : 'es'}</span>}
        </div>
        {(c.replacements || []).map((r, i) => (
          <div key={i} className="flex items-center gap-1.5 text-2xs bg-ink-900 border border-ink-600 rounded px-2 py-1">
            <span className="text-ink-200 truncate">“{r.find}” → “{r.replace}”</span>
            <button className="ml-auto text-ink-400 hover:text-red-400" title="Remove rule" onClick={() => set({ replacements: (c.replacements || []).filter((_, k) => k !== i) })}><Trash2 size={11} /></button>
          </div>
        ))}
      </Section>

      <Section title="Edit lines">
        <input className="nle-input" placeholder="Search captions… (or follow playhead)" value={lineFilter} onChange={(e) => setLineFilter(e.target.value)} />
        <div className="space-y-1 max-h-80 overflow-y-auto">
          {visibleLines.map((l) => {
            const active = now >= l.start && now < l.end;
            return (
              <div key={l.index} className={`flex items-start gap-1.5 rounded px-1.5 py-1 ${active ? 'bg-accent-soft' : ''}`}>
                <button className="text-2xs font-mono text-ink-400 hover:text-accent pt-1.5 w-10 shrink-0" onClick={() => ph.seek(l.start + 0.01)}>{fmtTime(l.start)}</button>
                <input className="nle-input py-1 text-xs" value={c.edits?.[l.index] ?? l.text}
                  onChange={(e) => set({ edits: { ...(c.edits || {}), [l.index]: e.target.value } })} />
              </div>
            );
          })}
          {!visibleLines.length && <p className="text-2xs text-ink-400">No captions.</p>}
        </div>
        {c.edits && Object.keys(c.edits).length > 0 && <Btn size="sm" onClick={() => set({ edits: undefined })}><Plus size={12} className="rotate-45" /> Clear {Object.keys(c.edits).length} edit(s)</Btn>}
      </Section>
    </div>
  );
}
