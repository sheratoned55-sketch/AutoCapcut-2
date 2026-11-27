import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Undo2, Redo2, Download, Check, Loader2, Play, FolderOpen, Wand2, FileText, LayoutTemplate, Captions, Sparkles, Palette, AudioLines, Clapperboard, PanelRightOpen, PanelRightClose, Terminal, X, CheckCircle2, AlertCircle, Circle, Languages } from 'lucide-react';
import { useStore } from '../../store';
import { ScriptTab, PipelinePanel, ExportOverlay, LogPanel } from '../EditorScreen';
import { PlayheadProvider } from './playhead';
import { Monitor } from './Monitor';
import { Timeline, TimelineSelection } from './Timeline';
import { MediaBin } from './MediaBin';
import { TemplateTab } from './TemplateTab';
import { CaptionsTab } from './CaptionsTab';
import { ColorTab, AnimationTab, AudioTab, ExportTab } from './InspectorTabs';
import { StyleTab } from './StyleTab';
import { Btn, IconBtn, useT } from '../ui';

type Tab = 'script' | 'style' | 'template' | 'captions' | 'animation' | 'color' | 'audio' | 'export';
const TABS: { id: Tab; label: string; Icon: typeof FileText }[] = [
  { id: 'script', label: 'Script', Icon: FileText },
  { id: 'style', label: 'Style', Icon: Clapperboard },
  { id: 'template', label: 'Template', Icon: LayoutTemplate },
  { id: 'captions', label: 'Captions', Icon: Captions },
  { id: 'animation', label: 'Animation', Icon: Sparkles },
  { id: 'color', label: 'Color', Icon: Palette },
  { id: 'audio', label: 'Audio', Icon: AudioLines },
  { id: 'export', label: 'Export', Icon: Download },
];

export function EditorShell() {
  return (
    <PlayheadProvider>
      <EditorInner />
    </PlayheadProvider>
  );
}

function EditorInner() {
  const store = useStore();
  const t = useT();
  const project = store.currentProject!;
  const [tab, setTab] = useState<Tab>(project.processed || project.autoMedia || store.pendingAutoBuild ? 'style' : 'script');
  const [wide, setWide] = useState(false);
  const [sel, setSel] = useState<TimelineSelection>({});
  const [timelineH, setTimelineH] = useState(250);
  const [logs, setLogs] = useState(false);
  const [name, setName] = useState(project.name);
  useEffect(() => setName(project.name), [project.id, project.name]);

  // Kick off a queued one-click auto build once the editor has the project.
  const started = useRef(false);
  useEffect(() => {
    if (store.pendingAutoBuild && !started.current) { started.current = true; store.runAutoBuild(); }
  }, [store.pendingAutoBuild, store]);

  // Ctrl/Cmd+Z, Ctrl+Shift+Z / Ctrl+Y
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? store.redo() : store.undo(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); store.redo(); }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [store]);

  const startResize = (e: React.MouseEvent) => {
    const y0 = e.clientY, h0 = timelineH;
    const move = (ev: MouseEvent) => setTimelineH(Math.max(150, Math.min(window.innerHeight * 0.6, h0 - (ev.clientY - y0))));
    const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); };
    window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
  };

  const commitName = () => { const n = name.trim(); if (n && n !== project.name) store.updateProject({ name: n }); else setName(project.name); };
  const running = project.pipelineSteps.some((s) => s.status === 'running');
  const isAuto = !!project.autoMedia || (!project.segments.length && !project.processed);
  const lang = store.settings?.uiLang || 'en';

  return (
    <div className="h-screen flex flex-col bg-ink-900 text-ink-100 overflow-hidden">
      <ExportOverlay />
      {/* ── Top bar ── */}
      <header className="h-12 shrink-0 flex items-center gap-2 px-2 border-b border-ink-700 bg-ink-850">
        <IconBtn title="Back to Home" onClick={store.closeProject}><ArrowLeft size={17} /></IconBtn>
        <div className="w-px h-6 bg-ink-700" />
        <input value={name} onChange={(e) => setName(e.target.value)} onBlur={commitName} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          aria-label="Project name"
          className="bg-transparent hover:bg-ink-750 focus:bg-ink-950 border border-transparent focus:border-ink-600 rounded px-2 py-1 text-sm font-semibold text-white w-56 focus:outline-none" />
        <span className="flex items-center gap-1 text-2xs text-ink-400 min-w-[64px]">
          {store.saveState === 'saving' ? <><Loader2 size={11} className="animate-spin" /> {t('Saving…')}</> : <><Check size={11} className="text-emerald-400" /> {t('Saved')}</>}
        </span>
        <div className="flex items-center gap-0.5 ml-1">
          <IconBtn title={`${t('Undo')} (Ctrl+Z)`} onClick={store.undo} disabled={!store.canUndo}><Undo2 size={16} /></IconBtn>
          <IconBtn title={`${t('Redo')} (Ctrl+Shift+Z)`} onClick={store.redo} disabled={!store.canRedo}><Redo2 size={16} /></IconBtn>
        </div>
        <div className="flex-1" />
        <IconBtn title={lang === 'ur' ? 'English labels' : 'اردو لیبل'} onClick={() => store.saveSettings({ ...(store.settings || { draftsRootPath: '', username: '' }), uiLang: lang === 'ur' ? 'en' : 'ur' })}><Languages size={16} /></IconBtn>
        {project.folders.mode === 'native' && (
          <Btn size="sm" onClick={store.reconnectFolders} title="Re-grant access to your media folders"><FolderOpen size={14} /> Reconnect</Btn>
        )}
        {isAuto ? (
          <Btn size="sm" variant="subtle" onClick={() => store.runAutoBuild()} disabled={running || !!(store.autoJob && !['done', 'error', 'cancelled'].includes(store.autoJob.stage))}
            title="Transcribe (if needed) and find free images for every segment without media">
            <Wand2 size={14} /> {project.processed ? t('Rebuild') : 'Auto build'}
          </Btn>
        ) : (
          <Btn size="sm" variant="subtle" onClick={() => store.runPipeline()} disabled={running || project.segments.length === 0}><Play size={14} /> {t('Process')}</Btn>
        )}
        <Btn variant="primary" onClick={() => { setTab('export'); }} className="px-4"><Download size={15} /> {t('Export')}</Btn>
      </header>

      <PipelinePanel />

      {/* ── Main area ── */}
      <div className="flex-1 min-h-0 flex">
        <aside className="w-64 shrink-0 border-r border-ink-700 min-h-0"><MediaBin selectedMediaId={sel.mediaId} onSelectMedia={(id) => setSel({ mediaId: id })} /></aside>
        <main className="flex-1 min-w-0 min-h-0"><Monitor /></main>
        <aside className={`${wide ? 'w-[640px]' : 'w-[360px]'} shrink-0 border-l border-ink-700 flex flex-col min-h-0 bg-ink-850 transition-[width]`}>
          <div className="flex items-center h-9 border-b border-ink-700 shrink-0 overflow-x-auto">
            {TABS.map(({ id, label, Icon }) => (
              <button key={id} onClick={() => setTab(id)} title={t(label)}
                className={`h-full flex items-center gap-1 px-2.5 text-xs font-medium border-b-2 whitespace-nowrap transition-colors ${tab === id ? 'border-accent text-white' : 'border-transparent text-ink-300 hover:text-white'}`}>
                <Icon size={13} /> {(wide || tab === id) && t(label)}
              </button>
            ))}
            <div className="flex-1" />
            <IconBtn title={wide ? 'Narrow inspector' : 'Widen inspector'} onClick={() => setWide(!wide)}>{wide ? <PanelRightClose size={15} /> : <PanelRightOpen size={15} />}</IconBtn>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto">
            {tab === 'script' && <div className="nle-host"><ScriptTab /></div>}
            {tab === 'style' && <StyleTab />}
            {tab === 'template' && <TemplateTab selectedId={sel.templateId} onSelect={(id) => setSel({ templateId: id })} />}
            {tab === 'captions' && <CaptionsTab />}
            {tab === 'animation' && <AnimationTab />}
            {tab === 'color' && <ColorTab selectedMediaId={sel.mediaId} />}
            {tab === 'audio' && <AudioTab />}
            {tab === 'export' && <ExportTab />}
          </div>
        </aside>
      </div>

      {/* ── Timeline ── */}
      <div onMouseDown={startResize} className="h-1 shrink-0 cursor-row-resize bg-ink-700 hover:bg-accent transition-colors" title="Drag to resize" />
      <div style={{ height: timelineH }} className="shrink-0 min-h-0">
        <Timeline selection={sel} onSelect={(s) => { setSel(s); if (s.templateId) setTab('template'); }} />
      </div>

      {/* ── Status bar ── */}
      <footer className="h-6 shrink-0 flex items-center gap-3 px-3 border-t border-ink-700 bg-ink-850 text-2xs text-ink-400">
        <button onClick={() => setLogs(!logs)} className={`flex items-center gap-1 hover:text-white ${logs ? 'text-white' : ''}`}><Terminal size={11} /> {t('Logs')} ({store.logs.length})</button>
        <span>{project.segments.length} segments · {project.clips.length} clips</span>
        {project.autoMedia && <span className="text-accent">Auto media</span>}
        <span className="ml-auto">AutoCapcut v{__APP_VERSION__}</span>
      </footer>
      {logs && (
        <div className="fixed bottom-6 left-0 right-0 z-40 max-h-[40vh] overflow-y-auto bg-ink-950 border-t border-ink-600 shadow-2xl">
          <div className="flex justify-end px-2 pt-1"><IconBtn title="Close logs" onClick={() => setLogs(false)}><X size={14} /></IconBtn></div>
          <LogPanel />
        </div>
      )}
      <AutoJobOverlay />
    </div>
  );
}

const STAGES: { key: string; label: string }[] = [
  { key: 'transcribe', label: 'Transcribing' },
  { key: 'visuals', label: 'Finding free images' },
  { key: 'timeline', label: 'Building timeline' },
  { key: 'style', label: 'Applying style' },
];

function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const s = Math.max(0, Math.floor((now - since) / 1000));
  return <span className="font-mono tabular-nums">{Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</span>;
}

export function AutoJobOverlay() {
  const store = useStore();
  const job = store.autoJob;
  const startRef = useRef<number>(Date.now());
  const stageRef = useRef<string>('');
  if (job && stageRef.current !== job.stage) { stageRef.current = job.stage; startRef.current = Date.now(); }
  if (!job) return null;
  const order = ['transcribe', 'visuals', 'timeline', 'style', 'done'];
  const cur = order.indexOf(job.stage);
  const finished = job.stage === 'done' || job.stage === 'error' || job.stage === 'cancelled';
  const tStep = store.currentProject?.pipelineSteps.find((s) => s.key === 'transcribe');
  const made = job.segments.filter((s) => s.status === 'done' || s.status === 'downloaded').length;
  const own = job.segments.filter((s) => s.status === 'own').length;
  const missing = job.segments.filter((s) => s.status === 'not-found').length;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-lg bg-ink-850 border border-ink-600 rounded-xl shadow-2xl">
        <div className="px-5 py-4 border-b border-ink-700">
          <h2 className="text-base font-semibold text-white flex items-center gap-2"><Wand2 size={16} className="text-accent" /> One-Click Auto Edit</h2>
          <p className="text-xs text-ink-400 mt-0.5">{job.message}</p>
        </div>
        <div className="px-5 py-4 space-y-3">
          {STAGES.map((s, i) => {
            const state = job.stage === 'error' && i === cur ? 'error' : cur > i || job.stage === 'done' ? 'done' : cur === i ? 'run' : 'wait';
            return (
              <div key={s.key} className="flex items-center gap-3">
                {state === 'done' ? <CheckCircle2 size={16} className="text-emerald-400" /> : state === 'run' ? <Loader2 size={16} className="text-accent animate-spin" /> : state === 'error' ? <AlertCircle size={16} className="text-red-400" /> : <Circle size={16} className="text-ink-500" />}
                <span className={`text-sm ${state === 'wait' ? 'text-ink-400' : 'text-ink-100'}`}>{s.label}</span>
                {s.key === 'transcribe' && state === 'run' && tStep?.message && <span className="text-2xs text-ink-400 truncate">{tStep.message}</span>}
                {s.key === 'visuals' && job.segments.length > 0 && <span className="text-2xs text-ink-400 ml-auto">{made} found{own ? ` · ${own} yours` : ''}{missing ? ` · ${missing} not found` : ''} / {job.segments.length}</span>}
              </div>
            );
          })}
          <div className="h-1.5 bg-ink-700 rounded-full overflow-hidden"><div className="h-full bg-accent transition-all" style={{ width: `${Math.round(job.progress * 100)}%` }} /></div>
          {job.segments.length > 0 && (
            <div className="flex flex-wrap gap-[3px] max-h-24 overflow-y-auto">
              {job.segments.map((s) => (
                <span key={s.index} title={`Segment ${s.index}: ${s.status}${s.provider ? ' (' + s.provider + ')' : ''}${s.keywords.length ? ' — ' + s.keywords.join(', ') : ''}`}
                  className={`w-2.5 h-2.5 rounded-sm ${s.status === 'done' || s.status === 'downloaded' ? 'bg-accent' : s.status === 'own' ? 'bg-emerald-500' : s.status === 'not-found' ? 'bg-amber-500' : s.status === 'making' || s.status === 'searching' ? 'bg-white animate-pulse' : 'bg-ink-600'}`} />
              ))}
            </div>
          )}
          {job.stage === 'transcribe' && (
            <div className="text-2xs text-ink-300 bg-ink-900 border border-ink-700 rounded p-2.5 space-y-1.5">
              <div className="flex items-center gap-2">
                <span>Running for <Elapsed since={startRef.current} /></span>
                <span className="text-ink-500">·</span>
                <span className="truncate">{tStep?.message || 'Preparing audio…'}</span>
              </div>
              <p className="text-ink-400">Transcription runs on your own PC. A 10-minute voiceover usually takes 1–3 minutes; progress updates every minute of audio. In a hurry? Skip it — images are then spaced evenly — or use the free online mode (Home → Settings).</p>
              <Btn size="sm" variant="subtle" onClick={store.skipTranscription}>Skip transcription</Btn>
            </div>
          )}
          {job.error && <p className="text-xs text-red-300">{job.error}</p>}
        </div>
        <div className="flex justify-end gap-2 px-5 py-3 border-t border-ink-700">
          {finished
            ? <Btn variant="primary" onClick={store.dismissAutoJob}>{job.stage === 'done' ? 'Open editor' : 'Close'}</Btn>
            : <Btn variant="subtle" onClick={store.cancelAutoBuild}>Cancel</Btn>}
        </div>
      </div>
    </div>
  );
}
