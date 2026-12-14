import { useMemo, useState } from 'react';
import { Music, Trash2, Play, Plus, Scissors, Undo2, Loader2, FolderOpen, Download, Save, ChevronDown, ChevronRight, Film } from 'lucide-react';
import { useStore } from '../../store';
import { MotionStyleId, AspectRatio, AudioMixSettings, AutoAnimationSettings, GradePresetId, GradeSettings, ImageFit, ResolutionPreset, VideoExportSettings, ExportMode, EditIntensity } from '../../types';
import { GRADES, DEFAULT_GRADE, DEFAULT_AUTO_ANIM, gradeFilter, MOTION_STYLES } from '../../lib/fx';
import { DEFAULT_AUDIO_MIX, SFX_LIBRARY, SFX_CATEGORIES, synthSfx } from '../../lib/audiomix';
import { SOUND_FLAVORS, flavorForPack } from '../../lib/sounddesign';
import { composeProject, transitionPacing, INTENSITY } from '../../lib/compose';
import { videoStyle } from '../../lib/videostyles';
import { RESOLUTIONS, frameDims, estimateExportBytes, formatBytes } from '../../lib/render';
import { AnimationPanel, ExportPanel, useImageUrls } from '../EditorScreen';
import { usePlayhead } from './playhead';
import { Btn, Section, Segmented, Select, Slider, Toggle, pickFiles, downloadText } from '../ui';

// ─── Color ──────────────────────────────────────────────────────

export function ColorTab({ selectedMediaId }: { selectedMediaId?: string }) {
  const store = useStore();
  const project = store.currentProject!;
  const g: GradeSettings = { ...DEFAULT_GRADE, ...(project.grade || {}) };
  const set = (p: Partial<GradeSettings>) => store.updateProject({ grade: { ...g, ...p } });
  const urls = useImageUrls(project, project.clips.slice(0, 1));
  const selUrls = useImageUrls(project, project.clips.filter((c) => c.media.id === selectedMediaId).slice(0, 1));
  const previewUrl = (selectedMediaId && selUrls.get(selectedMediaId)) || urls.get(project.clips[0]?.media.id || '');
  const perClip = selectedMediaId ? g.perClip?.[selectedMediaId] : undefined;

  const pick = (id: GradePresetId) => {
    if (selectedMediaId && scope === 'clip') set({ perClip: { ...(g.perClip || {}), [selectedMediaId]: id } });
    else set({ preset: id });
  };
  const [scope, setScope] = useState<'all' | 'clip'>('all');
  const current = scope === 'clip' && selectedMediaId ? perClip || g.preset : g.preset;

  return (
    <div>
      <Section title="Grade">
        <Segmented value={scope} onChange={setScope} options={[{ value: 'all', label: 'Whole video' }, { value: 'clip', label: 'Selected clip' }]} />
        {scope === 'clip' && !selectedMediaId && <p className="text-2xs text-amber-400">Select a clip on the timeline or in the media bin.</p>}
        <div className="grid grid-cols-3 gap-1.5">
          {GRADES.map((d) => (
            <button key={d.id} onClick={() => pick(d.id)} title={d.name}
              className={`rounded overflow-hidden border text-left ${current === d.id ? 'border-accent ring-1 ring-accent' : 'border-ink-600 hover:border-ink-400'}`}>
              <div className="relative aspect-video bg-ink-950">
                {previewUrl
                  ? <img src={previewUrl} alt="" className="absolute inset-0 w-full h-full object-cover" style={{ filter: gradeFilter({ ...g, adaptive: false }, d.id, null) }} />
                  : <div className="absolute inset-0" style={{ background: d.swatch }} />}
                {d.tints.map((t, i) => <div key={i} className="absolute inset-0" style={{ background: t.color, opacity: t.alpha * g.intensity, mixBlendMode: t.op as any }} />)}
              </div>
              <div className="px-1 py-0.5 text-2xs text-ink-200 truncate bg-ink-900">{d.name}</div>
            </button>
          ))}
        </div>
        {scope === 'clip' && perClip && <Btn size="sm" onClick={() => { const pc = { ...(g.perClip || {}) }; delete pc[selectedMediaId!]; set({ perClip: pc }); }}>Use whole-video grade for this clip</Btn>}
        <Slider label="Intensity" value={g.intensity} min={0} max={1} onChange={(v) => set({ intensity: v })} format={(v) => `${Math.round(v * 100)}%`} />
        <Toggle checked={g.adaptive} onChange={(v) => set({ adaptive: v })} label="Brightness-adaptive" hint="Evens out dark / bright images per clip" />
      </Section>
      <Section title="Film look">
        <Toggle checked={g.grain} onChange={(v) => set({ grain: v })} label="Film grain" />
        <Slider label="Grain strength" value={g.grainStrength} min={0} max={1} onChange={(v) => set({ grainStrength: v })} disabled={!g.grain} format={(v) => `${Math.round(v * 100)}%`} />
        <Toggle checked={g.vignette} onChange={(v) => set({ vignette: v })} label="Vignette" />
        <Slider label="Vignette strength" value={g.vignetteStrength} min={0} max={1} onChange={(v) => set({ vignetteStrength: v })} disabled={!g.vignette} format={(v) => `${Math.round(v * 100)}%`} />
      </Section>
    </div>
  );
}

// ─── Animation (auto + manual) ──────────────────────────────────

export function AnimationTab() {
  const store = useStore();
  const project = store.currentProject!;
  const a: AutoAnimationSettings = { ...DEFAULT_AUTO_ANIM, ...(project.autoAnimation || {}) };
  const set = (p: Partial<AutoAnimationSettings>) => store.updateProject({ autoAnimation: { ...a, ...p } });
  const manualCount = Object.keys(project.clipAnimations || {}).length;
  const [mode, setMode] = useState<'bulk' | 'auto'>('bulk');
  return (
    <div>
      <div className="px-3 pt-3 pb-2 border-b border-ink-700 space-y-1.5" data-qa="anim-mode">
        <Segmented value={mode} onChange={setMode} options={[{ value: 'bulk', label: 'Animations (bulk)' }, { value: 'auto', label: 'Auto motion' }]} />
        <p className="text-2xs text-ink-400">
          {mode === 'bulk'
            ? 'The 74 animations + transitions from v1.7.3. Select images and apply — they override auto motion on those images.'
            : `Camera motion from the chosen style for every image without a bulk animation${manualCount ? ` (${manualCount} image${manualCount === 1 ? '' : 's'} use a bulk animation)` : ''}.`}
        </p>
      </div>
      {mode === 'bulk' && <div className="nle-host"><AnimationPanel /></div>}
      {mode === 'auto' && <Section title="Auto animation">
        <Toggle checked={a.enabled} onChange={(v) => set({ enabled: v })} label="Auto animate" hint="Applies only to clips without a manual animation" />
        <div className={a.enabled ? 'space-y-2.5' : 'space-y-2.5 opacity-40 pointer-events-none'}>
          <Select label="Style" value={a.style || 'documentary'} onChange={(v) => set({ style: v as AutoAnimationSettings['style'] })}
            options={[{ value: 'documentary', label: 'Documentary (calm)' }, { value: 'true-crime', label: 'True crime (film burns)' }, { value: 'ai-story', label: 'AI story (zoom cuts)' }, { value: 'energetic', label: 'Energetic (fast)' }]} />
          <div data-qa="edit-intensity">
            <Select label="Editing intensity" value={a.intensity || 'professional'} onChange={(v) => set({ intensity: v as EditIntensity })}
              options={(Object.keys(INTENSITY) as EditIntensity[]).map((k) => ({ value: k, label: `${INTENSITY[k].name} — ${INTENSITY[k].desc}` }))} />
          </div>
          <Toggle checked={a.kenBurns} onChange={(v) => set({ kenBurns: v })} label="Camera motion" hint="Alternating moves — never the same twice in a row" />
          <Select label="Motion style" value={a.motionStyle || 'documentary'} onChange={(v) => set({ motionStyle: v })}
            options={MOTION_STYLES.map((m) => ({ value: m.id, label: `${m.name} — ${m.desc}` }))} />
          <MoveSet value={a.motionSet || []} onChange={(ms) => set({ motionSet: ms })} styleId={a.pack} />
          <Slider label="Move strength" value={a.kenBurnsAmount} min={0.03} max={0.25} step={0.005} onChange={(v) => set({ kenBurnsAmount: v })} disabled={!a.kenBurns} format={(v) => `${Math.round(v * 100)}%`} />
          <Toggle checked={a.punchIn} onChange={(v) => set({ punchIn: v })} label="Keyword punch-in" hint="Quick push-in on important words" />
          <Select label="Transitions" value={a.transition} onChange={(v) => set({ transition: v as AutoAnimationSettings['transition'], transitionSet: undefined })}
            options={[{ value: 'auto', label: 'Auto (by style)' }, { value: 'crossfade', label: 'Crossfade' }, { value: 'zoom-cut', label: 'Zoom cut' }, { value: 'film-burn', label: 'Film burn' }, { value: 'slide', label: 'Slide' }, { value: 'none', label: 'None' }]} />
          <Select label="When transitions happen" value={a.pacing || ''} onChange={(v) => set({ pacing: (v || undefined) as AutoAnimationSettings['pacing'] })}
            options={[
              { value: '', label: `Auto (${{ documentary: 'documentary pacing', 'hard-cut': 'YouTube documentary hard cuts', 'every-cut': 'every image change' }[transitionPacing(project)]})` },
              { value: 'hard-cut', label: 'YouTube documentary — ~95% hard cuts, dip to black at chapters' },
              { value: 'documentary', label: 'Classic documentary — cuts; dissolve on pauses; dip to black at chapters' },
              { value: 'every-cut', label: 'On every image change (Shorts / energetic)' },
            ]} />
          <Select label="Shot rhythm" value={String(a.shotLength || 0)} onChange={(v) => set({ shotLength: Number(v) || undefined })}
            options={[
              { value: '0', label: 'Off — one shot per image' },
              { value: '1.8', label: 'Very fast — new framing every ~1.8 s (Shorts)' },
              { value: '2.2', label: 'Fast — every ~2.2 s' },
              { value: '3', label: 'YouTube documentary — every ~3 s' },
              { value: '4', label: 'Calm — every ~4 s (long-form)' },
            ]} />
          <p data-qa="shot-rhythm-hint" className="text-2xs text-ink-400 -mt-1">Long images are re-framed (wide → close on another part, new camera move) with a hard cut. Image timing never changes.</p>
          <Slider label="Transition duration" value={a.transitionDuration} min={0.15} max={1.5} step={0.05} onChange={(v) => set({ transitionDuration: v })} disabled={a.transition === 'none'} format={(v) => `${v.toFixed(2)}s`} />
        </div>
      </Section>}
    </div>
  );
}

/** The camera moves a style cycles image by image — add, remove, reorder. */
function MoveSet({ value, onChange, styleId }: { value: MotionStyleId[]; onChange: (v: MotionStyleId[]) => void; styleId?: string }) {
  const [add, setAdd] = useState<MotionStyleId>('documentary');
  const name = (id: string) => MOTION_STYLES.find((m) => m.id === id)?.name || id;
  const move = (i: number, d: number) => { const n = [...value]; const j = i + d; if (j < 0 || j >= n.length) return; [n[i], n[j]] = [n[j], n[i]]; onChange(n); };
  const fromStyle = videoStyle(styleId)?.motionSet;
  return (
    <div className="space-y-1.5" data-qa="move-set">
      <span className="block text-xs text-ink-200">Camera moves, image by image ({value.length || 1})</span>
      {value.length ? (
        <div className="space-y-0.5">
          {value.map((m, i) => (
            <div key={i} className="flex items-center gap-1 text-2xs bg-ink-900 border border-ink-600 rounded px-1.5 py-0.5" data-qa="move-item">
              <span className="text-ink-500 w-4">{i + 1}</span>
              <span className="flex-1 text-ink-100 truncate" title={MOTION_STYLES.find((x) => x.id === m)?.desc}>{name(m)}</span>
              <button className="text-ink-400 hover:text-white px-0.5" onClick={() => move(i, -1)} title="Earlier">↑</button>
              <button className="text-ink-400 hover:text-white px-0.5" onClick={() => move(i, 1)} title="Later">↓</button>
              <button className="text-ink-400 hover:text-red-400 px-0.5" data-qa="move-del" onClick={() => onChange(value.filter((_, k) => k !== i))} title="Remove"><Trash2 size={10} /></button>
            </div>
          ))}
        </div>
      ) : <p className="text-2xs text-ink-400">Every image uses the motion style above. Add moves to cycle them image by image.</p>}
      <div className="flex gap-1">
        <select className="nle-input py-0.5 text-xs flex-1" value={add} onChange={(e) => setAdd(e.target.value as MotionStyleId)}>
          {MOTION_STYLES.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <Btn size="sm" variant="subtle" data-qa="move-add" onClick={() => onChange([...value, add])}><Plus size={11} /> Add</Btn>
      </div>
      <div className="flex gap-1.5 flex-wrap">
        {fromStyle && <Btn size="sm" onClick={() => onChange(fromStyle)}>Style’s 10 moves</Btn>}
        {value.length > 0 && <Btn size="sm" onClick={() => onChange([])}>Clear</Btn>}
      </div>
    </div>
  );
}

// ─── Audio ──────────────────────────────────────────────────────

let previewCtx: AudioContext | null = null;
export function previewSfx(kind: string, volume = 0.7) {
  try {
    if (!previewCtx) previewCtx = new AudioContext();
    const data = synthSfx(kind, previewCtx.sampleRate);
    const b = previewCtx.createBuffer(1, data.length, previewCtx.sampleRate);
    b.getChannelData(0).set(data);
    const src = previewCtx.createBufferSource();
    const g = previewCtx.createGain();
    g.gain.value = volume;
    src.buffer = b; src.connect(g); g.connect(previewCtx.destination); src.start();
  } catch { /* no audio */ }
}

export function AudioTab() {
  const store = useStore();
  const project = store.currentProject!;
  const ph = usePlayhead();
  const m: AudioMixSettings = { ...DEFAULT_AUDIO_MIX, ...(project.audioMix || {}), sfx: { ...DEFAULT_AUDIO_MIX.sfx, ...(project.audioMix?.sfx || {}) } };
  const set = (p: Partial<AudioMixSettings>) => store.updateProject({ audioMix: { ...m, ...p } });
  const setSfx = (p: Partial<AudioMixSettings['sfx']>) => set({ sfx: { ...m.sfx, ...p } });
  const ve = project.videoExport;
  const voice = ve?.audioVolume ?? m.voiceVolume ?? 1;
  const setVoice = (v: number) => store.updateProject({
    audioMix: { ...m, voiceVolume: v },
    videoExport: { ...(ve || { resolution: '1080p', fps: 30, aspectRatio: '16:9', imageFit: 'cover' }), audioVolume: v },
  });
  const sil = project.silence;
  const [thr, setThr] = useState(sil?.thresholdDb ?? -40);
  const [gap, setGap] = useState(sil?.minGap ?? 0.6);
  const [busy, setBusy] = useState(false);
  const [lib, setLib] = useState<string>('impact');
  const removed = sil?.enabled ? sil.cuts.reduce((s, c) => s + (c.end - c.start), 0) : 0;
  const sfxOpts = SFX_LIBRARY.map((s) => ({ value: s.id as string, label: `${s.cat} · ${s.name}` }));
  const soundCount = useMemo(() => (m.sfx.smart ? composeProject(project, store.settings?.captionPresets || []).sfx.length : 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [m.sfx.smart, m.sfx.flavor, m.sfx.everyCut, m.sfx.templateText, m.sfx.keywordDensity, project.transcript, project.templateInstances, project.transitions, project.autoAnimation, project.clips, project.audioMix?.sfxEvents]);

  return (
    <div>
      <Section title="Voiceover (your recording)">
        <Slider label="Volume" value={voice} min={0} max={3} step={0.05} onChange={setVoice} format={(v) => `${Math.round(v * 100)}%`} />
        <p className="text-2xs text-ink-400">Quality-preserving gain (no pitch or speed change). Peaks above full scale are smoothly limited so it never distorts.</p>
        <Toggle checked={m.noiseClean} onChange={(v) => set({ noiseClean: v })} label="Noise clean" hint="Cuts low hum/rumble and soft room hiss" />
        <div data-qa="loudness">
          <Toggle checked={!!m.loudness} onChange={(v) => set({ loudness: v })} label="Loudness normalize (−14 LUFS)" hint="Export only: one fixed volume change so the voice sits at YouTube's level; music and sounds keep their balance" />
        </div>
      </Section>

      <Section title="Silence remover">
        <Slider label="Threshold" value={thr} min={-60} max={-20} step={1} onChange={setThr} format={(v) => `${v} dB`} />
        <Slider label="Min gap" value={gap} min={0.2} max={2} step={0.05} onChange={setGap} format={(v) => `${v.toFixed(2)}s`} />
        <div className="flex gap-1.5">
          <Btn size="sm" variant="primary" disabled={busy || !project.processed} onClick={async () => {
            setBusy(true);
            try { await store.detectSilence(thr, gap); } catch (e: any) { store.addLog(e.message, 'error'); } finally { setBusy(false); }
          }}>{busy ? <Loader2 size={12} className="animate-spin" /> : <Scissors size={12} />} Remove silences</Btn>
          {sil?.enabled && <Btn size="sm" variant="subtle" onClick={() => store.undo()}><Undo2 size={12} /> Undo</Btn>}
          {sil?.enabled && <Btn size="sm" onClick={() => store.clearSilence()}>Turn off</Btn>}
        </div>
        {sil?.enabled && <p className="text-2xs text-emerald-400">{sil.cuts.length} pauses · {removed.toFixed(1)}s cut. Non-destructive: images, captions and timings stay locked to the voice.</p>}
      </Section>

      <Section title="Background music">
        {m.musicBlobId ? (
          <div className="flex items-center gap-2 text-xs bg-ink-900 border border-ink-600 rounded px-2 py-1.5">
            <Music size={13} className="text-sky-300 shrink-0" /><span className="truncate text-ink-100">{m.musicName}</span>
            <button className="ml-auto text-ink-400 hover:text-red-400" title="Remove music" onClick={() => store.setMusic(null)}><Trash2 size={12} /></button>
          </div>
        ) : (
          <Btn size="sm" variant="subtle" onClick={async () => { const f = await pickFiles('audio/*', false); if (f[0]) store.setMusic(f[0]); }}><Plus size={12} /> Add music file</Btn>
        )}
        <Slider label="Music volume" value={m.musicVolume} min={0} max={1} onChange={(v) => set({ musicVolume: v })} format={(v) => `${Math.round(v * 100)}%`} disabled={!m.musicBlobId} />
        <Toggle checked={m.duck} onChange={(v) => set({ duck: v })} label="Auto-duck under voice" />
        <Slider label="Duck strength" value={m.duckStrength} min={0} max={1} onChange={(v) => set({ duckStrength: v })} disabled={!m.duck} format={(v) => `${Math.round(v * 100)}%`} />
      </Section>

      <Section title="Auto sound design (made in-app)">
        <Toggle checked={!!m.sfx.smart} onChange={(v) => setSfx({ smart: v, flavor: m.sfx.flavor || flavorForPack(project.autoAnimation?.pack) })} label="Auto sound design" hint="A matching sound for every transition, template animation and keyword — no sound files needed" />
        {m.sfx.smart && (
          <>
            <Select label="Sound flavour" value={m.sfx.flavor || flavorForPack(project.autoAnimation?.pack)} onChange={(v) => setSfx({ flavor: v })} options={SOUND_FLAVORS.map((f) => ({ value: f.id, label: f.name }))} />
            <Toggle checked={m.sfx.everyCut !== false} onChange={(v) => setSfx({ everyCut: v })} label="Sound on every image change" hint="Whoosh / swipe / hit on each new image, even without a transition" />
            <Toggle checked={m.sfx.templateText !== false} onChange={(v) => setSfx({ templateText: v })} label="Sound when template text appears" hint="Soft pops on keywords and numbers as titles, labels and photo templates animate in" />
            <Select label="Caption keyword pops" value={m.sfx.keywordDensity || 'some'} onChange={(v) => setSfx({ keywordDensity: v as any })}
              options={[{ value: 'off', label: 'Off' }, { value: 'some', label: 'Some (every few seconds)' }, { value: 'many', label: 'Many (most keywords)' }]} />
            <p className="text-2xs text-emerald-400">{soundCount} sounds placed on the timeline (pink diamonds on the SFX track). Change a template's sound in its editor.</p>
          </>
        )}
        <Slider label="SFX volume" value={m.sfx.volume} min={0} max={1} onChange={(v) => setSfx({ volume: v })} format={(v) => `${Math.round(v * 100)}%`} />
      </Section>

      {!m.sfx.smart && <Section title="Simple auto SFX">
        <div className="grid grid-cols-[1fr_auto] gap-2 items-end">
          <Toggle checked={m.sfx.whoosh} onChange={(v) => setSfx({ whoosh: v })} label="On segment change" />
          <span />
          <Select value={m.sfx.onCut || 'whoosh'} options={sfxOpts} onChange={(v) => setSfx({ onCut: v })} />
          <button className="text-ink-300 hover:text-white pb-2" title="Preview" onClick={() => previewSfx(m.sfx.onCut || 'whoosh', m.sfx.volume)}><Play size={13} /></button>
          <Toggle checked={m.sfx.reveal} onChange={(v) => setSfx({ reveal: v })} label="On template reveal" />
          <span />
          <Select value={m.sfx.onTemplate || 'reveal'} options={sfxOpts} onChange={(v) => setSfx({ onTemplate: v })} />
          <button className="text-ink-300 hover:text-white pb-2" title="Preview" onClick={() => previewSfx(m.sfx.onTemplate || 'reveal', m.sfx.volume)}><Play size={13} /></button>
          <Toggle checked={m.sfx.click} onChange={(v) => setSfx({ click: v })} label="On keyword pops" />
          <span />
          <Select value={m.sfx.onKeyword || 'click'} options={sfxOpts} onChange={(v) => setSfx({ onKeyword: v })} />
          <button className="text-ink-300 hover:text-white pb-2" title="Preview" onClick={() => previewSfx(m.sfx.onKeyword || 'click', m.sfx.volume)}><Play size={13} /></button>
        </div>
      </Section>}

      <Section title={`Sound library (${SFX_LIBRARY.length}) · click to hear`}>
        {SFX_CATEGORIES.map((cat) => (
          <div key={cat}>
            <h5 className="text-2xs text-ink-400 mb-1">{cat}</h5>
            <div className="grid grid-cols-2 gap-1">
              {SFX_LIBRARY.filter((x) => x.cat === cat).map((s) => (
                <button key={s.id} data-qa="sfx-lib" onClick={() => { setLib(s.id); previewSfx(s.id, m.sfx.volume); }}
                  className={`flex items-center gap-1.5 text-2xs rounded border px-2 py-1.5 ${lib === s.id ? 'border-accent bg-accent-soft text-white' : 'border-ink-600 text-ink-200 hover:border-ink-400'}`}>
                  <Play size={10} /> {s.name}
                </button>
              ))}
            </div>
          </div>
        ))}
        <Btn size="sm" variant="subtle" onClick={() => set({ sfxEvents: [...(m.sfxEvents || []), { id: crypto.randomUUID(), time: ph.get(), kind: lib }].sort((x, y) => x.time - y.time) })}>
          <Plus size={12} /> Add “{SFX_LIBRARY.find((s) => s.id === lib)?.name}” at playhead
        </Btn>
        {(m.sfxEvents?.length || 0) > 0 && <p className="text-2xs text-ink-400">{m.sfxEvents!.length} placed sound(s) — click a white diamond on the SFX track to remove it.</p>}
      </Section>
    </div>
  );
}

// ─── Export ─────────────────────────────────────────────────────

export function ExportTab() {
  const store = useStore();
  const project = store.currentProject!;
  const ve: VideoExportSettings = { resolution: '1080p', fps: 30, aspectRatio: '16:9', imageFit: 'cover', audioVolume: project.audioMix?.voiceVolume ?? 1, ...(project.videoExport || {}) };
  const set = (p: Partial<VideoExportSettings>) => store.updateProject({ videoExport: { ...ve, ...p } });
  const [ratios, setRatios] = useState<AspectRatio[]>([ve.aspectRatio]);
  const [recipeName, setRecipeName] = useState('');
  const [capcut, setCapcut] = useState(false);
  const exporting = !!store.videoExportState?.active;
  const outDur = project.silence?.enabled ? project.audioDuration - project.silence.cuts.reduce((s, c) => s + c.end - c.start, 0) : project.audioDuration;
  const est = estimateExportBytes(ve.resolution, outDur || 0, ve.mode) * ratios.length;
  const toggleRatio = (r: AspectRatio) => setRatios((cur) => (cur.includes(r) ? (cur.length > 1 ? cur.filter((x) => x !== r) : cur) : [...cur, r]));

  return (
    <div>
      <Section title="Video (MP4)">
        <Select label="Resolution" value={ve.resolution} onChange={(v) => set({ resolution: v as ResolutionPreset })}
          options={(Object.keys(RESOLUTIONS) as ResolutionPreset[]).map((r) => ({ value: r, label: RESOLUTIONS[r].label }))} />
        <div>
          <span className="block text-xs text-ink-200 mb-1">Frame rate</span>
          <Segmented value={String(ve.fps) as '30' | '60'} onChange={(v) => set({ fps: Number(v) as 30 | 60 })} options={[{ value: '30', label: '30 fps' }, { value: '60', label: '60 fps' }]} />
        </div>
        <div data-qa="export-mode">
          <span className="block text-xs text-ink-200 mb-1">Export mode</span>
          <Segmented value={ve.mode || 'balanced'} onChange={(v) => set({ mode: v as ExportMode })}
            options={[{ value: 'fast', label: 'Fast' }, { value: 'balanced', label: 'Balanced' }, { value: 'quality', label: 'Max quality' }]} />
          <p className="text-2xs text-ink-400 mt-1">{(ve.mode || 'balanced') === 'fast' ? 'Quickest encoder settings. Same size, frame rate and every frame; picture very slightly softer at the same file size.' : ve.mode === 'quality' ? 'Slower encoder settings and up to 1.4× the bitrate: best picture, bigger file, slower export.' : 'Recommended: good speed and picture quality.'}</p>
        </div>
        <div data-qa="encoder-pref">
          <Select label="Encoder" value={store.settings?.exportEncoder || 'auto'}
            onChange={(v) => store.saveSettings({ ...(store.settings || { draftsRootPath: '', username: '' }), exportEncoder: v as 'auto' | 'hardware' | 'software', hwEncoderDropsFrames: false })}
            options={[
              { value: 'auto', label: 'Auto — fastest that keeps every frame (recommended)' },
              { value: 'hardware', label: 'Graphics chip (Intel Quick Sync / AMD / NVIDIA)' },
              { value: 'software', label: 'Software (CPU) — always smooth' },
            ]} />
          {store.settings?.hwEncoderDropsFrames && (store.settings?.exportEncoder || 'auto') === 'auto' && (
            <p className="text-2xs text-amber-400 mt-1">Your graphics chip's encoder dropped frames once, so Auto now uses the software encoder (smooth video).
              <button className="ml-1 text-accent hover:text-accent-hover" onClick={() => store.saveSettings({ ...(store.settings || { draftsRootPath: '', username: '' }), hwEncoderDropsFrames: false })}>Try hardware again</button></p>
          )}
        </div>
        {store.lastExportStats && (
          <p className="text-2xs text-ink-300 bg-ink-900 border border-ink-600 rounded px-2 py-1.5" data-qa="last-export">
            <b className="text-white">Last export:</b> {store.lastExportStats.text}
          </p>
        )}
        <Select label="Image fit" value={ve.imageFit} onChange={(v) => set({ imageFit: v as ImageFit })}
          options={[{ value: 'cover', label: 'Cover (fill, may crop)' }, { value: 'contain', label: 'Contain (letterbox)' }, { value: 'fill', label: 'Stretch' }]} />
        <div>
          <span className="block text-xs text-ink-200 mb-1">Aspect ratios (auto reframe — one job)</span>
          <div className="flex gap-1.5 flex-wrap">
            {(['16:9', '9:16', '1:1', '4:3'] as AspectRatio[]).map((r) => {
              const d = frameDims(ve.resolution, r);
              return (
                <button key={r} onClick={() => toggleRatio(r)}
                  className={`text-xs rounded border px-2 py-1 ${ratios.includes(r) ? 'border-accent bg-accent-soft text-white' : 'border-ink-600 text-ink-300 hover:text-white'}`}>
                  {r} <span className="text-2xs text-ink-400">{d.w}×{d.h}</span>
                </button>
              );
            })}
          </div>
          <p className="text-2xs text-ink-400 mt-1">Captions and templates are re-laid out for each frame size.</p>
        </div>
        <p className="text-2xs text-ink-400">Estimated size ≈ <span className={est > 2 * 1_073_741_824 ? 'text-amber-400' : 'text-ink-200'}>{formatBytes(est)}</span>{ratios.length > 1 ? ` for ${ratios.length} files` : ''}</p>
        {store.nativeExport ? (
          <div className="flex items-center gap-1.5 text-2xs bg-ink-900 border border-ink-600 rounded px-2 py-1.5">
            <FolderOpen size={12} className="text-ink-400 shrink-0" />
            <span className="truncate text-ink-200 font-mono">{store.videoExportFolder || 'Videos folder'}</span>
            <button onClick={() => store.pickVideoExportFolder()} className="ml-auto text-accent hover:text-accent-hover shrink-0">Change…</button>
          </div>
        ) : <p className="text-2xs text-ink-400">Browser: saves to Downloads. The desktop app streams straight to your chosen folder.</p>}
        <Btn variant="primary" size="lg" className="w-full" disabled={!project.processed || !project.clips.length || exporting} onClick={() => store.startMultiExport(ve, ratios)}>
          {exporting ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />} {exporting ? 'Exporting…' : `Export ${ratios.length > 1 ? `${ratios.length} videos` : 'MP4'}`}
        </Btn>
        {store.lastExportPath && store.nativeExport && <Btn size="sm" onClick={store.revealLastExport}><FolderOpen size={12} /> Show last export</Btn>}
        {!project.processed && <p className="text-2xs text-amber-400">Process the project first.</p>}
      </Section>

      <CreditsSection />

      <Section title="Recipes (save this whole setup)">
        <div className="flex gap-1.5">
          <input className="nle-input" placeholder="Recipe name, e.g. True Crime Shorts" value={recipeName} onChange={(e) => setRecipeName(e.target.value)} />
          <Btn size="sm" variant="subtle" onClick={() => { store.saveRecipe(recipeName); setRecipeName(''); }}><Save size={12} /> Save</Btn>
        </div>
        {(store.settings?.recipes || []).map((r) => (
          <div key={r.id} className="flex items-center gap-1.5 text-xs bg-ink-900 border border-ink-600 rounded px-2 py-1.5">
            <span className="truncate text-ink-100">{r.name}</span>
            <button className="ml-auto text-accent hover:text-accent-hover text-2xs" onClick={() => store.applyRecipe(r.id)}>Apply</button>
            <button className="text-ink-400 hover:text-red-400" title="Delete recipe" onClick={() => store.deleteRecipe(r.id)}><Trash2 size={11} /></button>
          </div>
        ))}
        <p className="text-2xs text-ink-400">Captions, colour, auto animation, audio mix, silence settings and export format — apply to any project or pick one on Home.</p>
      </Section>

      <div className="border-b border-ink-700">
        <button onClick={() => setCapcut(!capcut)} className="w-full flex items-center gap-1.5 px-3 py-2.5 nle-label hover:text-white">
          {capcut ? <ChevronDown size={13} /> : <ChevronRight size={13} />} <Film size={12} /> CapCut draft (optional)
        </button>
        {capcut && <div className="nle-host"><ExportPanel /></div>}
      </div>
    </div>
  );
}

function CreditsSection() {
  const store = useStore();
  const project = store.currentProject!;
  const items = project.segments.flatMap((s) => s.matchedMedia.filter((m) => m.source).map((m) => ({ seg: s.index, src: m.source! })));
  if (!items.length) return null;
  const text = () => ['Image credits:', ...items.map(({ seg, src }) => `#${seg} — ${src.provider}${src.author ? ` / ${src.author}` : ''} — ${src.license} — ${src.url}`)].join('\n');
  return (
    <Section title={`Image credits (${items.length})`}>
      <p className="text-2xs text-ink-400">Source, author and licence of every free image — paste into your YouTube description (required for CC BY images).</p>
      <div className="flex gap-1.5">
        <Btn size="sm" variant="subtle" onClick={() => downloadText(`${project.name.replace(/[^a-zA-Z0-9 _-]/g, '') || 'video'}_credits.txt`, text())}><Download size={12} /> Save credits.txt</Btn>
        <Btn size="sm" onClick={() => navigator.clipboard?.writeText(text())}>Copy</Btn>
      </div>
    </Section>
  );
}
