import { useEffect, useMemo, useRef, useState } from 'react';
import { Film, Captions as CaptionsIcon, Music, Zap, Mic, ZoomIn, ZoomOut, Maximize, LayoutTemplate, Trash2, X, ImagePlus, Video, Upload, Loader2 } from 'lucide-react';
import { useStore } from '../../store';
import { composeProject } from '../../lib/compose';
import { templateDef } from '../../lib/templates';
import { SFX_LIBRARY } from '../../lib/audiomix';
import { useImageUrls } from '../EditorScreen';
import { usePlayhead } from './playhead';
import { IconBtn, fmtTime, pickFiles } from '../ui';
import { ACCEPT_MEDIA } from '../../lib/convert';

const HEAD_W = 112;
const TRACK_H = { video: 56, template: 26, captions: 26, voice: 30, music: 26, sfx: 24 };

export interface TimelineSelection {
  mediaId?: string;
  templateId?: string;
}

export function Timeline({ selection, onSelect }: { selection: TimelineSelection; onSelect: (s: TimelineSelection) => void }) {
  const store = useStore();
  const project = store.currentProject!;
  const ph = usePlayhead();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const playheadRef = useRef<HTMLDivElement | null>(null);
  const total = Math.max(1, project.audioDuration || project.clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0));
  const [pps, setPps] = useState(8); // pixels per second
  const [view, setView] = useState({ left: 0, width: 1200 });
  const comp = useMemo(() => composeProject(project, store.settings?.captionPresets || []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [project.clips, project.transcript, project.segments, project.captions, project.templateInstances, project.audioMix, project.autoAnimation, store.settings?.captionPresets]);
  const imageUrls = useImageUrls(project, project.clips);
  const width = Math.ceil(total * pps);

  // ── Multi-select + delete ─────────────────────────────────────
  // Keys: clip:<seg>:<mediaId> · tpl:<id> · sfx:<time> (automatic sound) ·
  // msfx:<id> (sound you added) · cap:<start> (caption line) · music.
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [pendingClips, setPendingClips] = useState<{ segIndex: number; mediaId: string }[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const pick = (key: string, e: React.MouseEvent) => {
    const multi = e.ctrlKey || e.metaKey || e.shiftKey;
    setPicked((prev) => {
      if (!multi) return new Set([key]);
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  };
  useEffect(() => { setPicked(new Set()); setPendingClips(null); }, [project.id]);
  const deletePicked = () => {
    const keys = [...picked];
    if (!keys.length) return;
    const up: any = {};
    const tplIds = new Set(keys.filter((k) => k.startsWith('tpl:')).map((k) => k.slice(4)));
    if (tplIds.size) up.templateInstances = (project.templateInstances || []).filter((t) => !tplIds.has(t.id));
    const mix = project.audioMix;
    const sfxTimes = keys.filter((k) => k.startsWith('sfx:')).map((k) => parseFloat(k.slice(4)));
    const msfx = new Set(keys.filter((k) => k.startsWith('msfx:')).map((k) => k.slice(5)));
    if (mix && (sfxTimes.length || msfx.size || picked.has('music'))) {
      up.audioMix = {
        ...mix,
        sfx: { ...mix.sfx, muted: [...(mix.sfx?.muted || []), ...sfxTimes] },
        sfxEvents: (mix.sfxEvents || []).filter((e) => !msfx.has(e.id)),
        ...(picked.has('music') ? { musicBlobId: undefined, musicName: undefined } : {}),
      };
    }
    const caps = keys.filter((k) => k.startsWith('cap:')).map((k) => parseFloat(k.slice(4)));
    if (caps.length && project.captions) up.captions = { ...project.captions, hiddenLines: [...(project.captions.hiddenLines || []), ...caps] };
    if (Object.keys(up).length) store.updateProject(up);
    const clips = keys.filter((k) => k.startsWith('clip:')).map((k) => { const [, seg, ...id] = k.split(':'); return { segIndex: parseInt(seg), mediaId: id.join(':') }; });
    setPendingClips(clips.length ? clips : null);
    setPicked(new Set());
    if (tplIds.size) onSelect({});
  };
  const runReplace = async (how: 'image' | 'video' | 'gap' | 'files') => {
    if (!pendingClips) return;
    let files: File[] | undefined;
    if (how === 'files') { files = await pickFiles(ACCEPT_MEDIA); if (!files.length) return; }
    setBusy(how);
    try { await store.replaceMedia(pendingClips, how, files); } finally { setBusy(null); setPendingClips(null); }
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && picked.size) { e.preventDefault(); deletePicked(); }
      else if (e.key === 'Escape') { setPicked(new Set()); setPendingClips(null); }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });
  // overlapping templates go on separate lanes so every one can be clicked
  const tplLanes = useMemo(() => {
    const lane = new Map<string, number>();
    const ends: number[] = [];
    for (const t of [...(project.templateInstances || [])].sort((a, b) => a.start - b.start)) {
      let k = ends.findIndex((e) => e <= t.start + 0.01);
      if (k < 0) { k = ends.length; ends.push(0); }
      ends[k] = t.start + t.duration;
      lane.set(t.id, k);
    }
    return { lane, n: Math.max(1, Math.min(6, ends.length)) };
  }, [project.templateInstances]);
  const ring = (key: string) => (picked.has(key) ? ' ring-2 ring-red-400 ring-offset-1 ring-offset-ink-900' : '');

  // fit to width on first open
  useEffect(() => {
    const el = scrollRef.current;
    if (el && total > 1) setPps(Math.max(1, Math.min(60, (el.clientWidth - HEAD_W - 20) / total)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id, total > 1]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const upd = () => setView({ left: el.scrollLeft, width: el.clientWidth });
    upd();
    el.addEventListener('scroll', upd, { passive: true });
    const ro = new ResizeObserver(upd); ro.observe(el);
    return () => { el.removeEventListener('scroll', upd); ro.disconnect(); };
  }, []);

  // playhead (direct DOM — no React re-render per frame)
  useEffect(() => ph.subscribe((t, playing) => {
    const x = HEAD_W + t * pps;
    if (playheadRef.current) playheadRef.current.style.transform = `translateX(${x}px)`;
    const el = scrollRef.current;
    if (playing && el && (x > el.scrollLeft + el.clientWidth - 60 || x < el.scrollLeft + HEAD_W)) el.scrollLeft = x - HEAD_W - 40;
  }), [ph, pps]);
  useEffect(() => { if (playheadRef.current) playheadRef.current.style.transform = `translateX(${HEAD_W + ph.get() * pps}px)`; }, [pps, ph]);

  const visStart = Math.max(0, (view.left - HEAD_W) / pps - 2);
  const visEnd = (view.left + view.width) / pps + 2;
  const inView = (s: number, e: number) => e >= visStart && s <= visEnd;

  const timeFromEvent = (e: React.MouseEvent | MouseEvent) => {
    const el = scrollRef.current!;
    const rect = el.getBoundingClientRect();
    return Math.max(0, Math.min(total, (e.clientX - rect.left + el.scrollLeft - HEAD_W) / pps));
  };
  const startScrub = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    ph.seek(timeFromEvent(e));
    const move = (ev: MouseEvent) => ph.seek(timeFromEvent(ev));
    const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  const zoom = (f: number) => {
    const el = scrollRef.current;
    const center = el ? (el.scrollLeft + el.clientWidth / 2 - HEAD_W) / pps : 0;
    const next = Math.max(0.5, Math.min(200, pps * f));
    setPps(next);
    requestAnimationFrame(() => { if (el) el.scrollLeft = center * next - el.clientWidth / 2 + HEAD_W; });
  };
  const fit = () => { const el = scrollRef.current; if (el) setPps(Math.max(0.5, (el.clientWidth - HEAD_W - 20) / total)); };

  // ruler ticks
  const tickStep = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600].find((s) => s * pps >= 70) || 600;
  const ticks: number[] = [];
  for (let t = Math.floor(visStart / tickStep) * tickStep; t <= Math.min(total, visEnd); t += tickStep) ticks.push(t);

  const cuts = project.silence?.enabled ? project.silence.cuts : [];
  const music = project.audioMix?.musicBlobId ? project.audioMix.musicName || 'Music' : null;
  const manualSfx = project.audioMix?.sfxEvents || [];
  const removeManualSfx = (id: string) => {
    const mix = project.audioMix!;
    store.updateProject({ audioMix: { ...mix, sfxEvents: (mix.sfxEvents || []).filter((e) => e.id !== id) } });
  };
  const sfxName = (k: string) => SFX_LIBRARY.find((s) => s.id === k)?.name || k;

  const Row = ({ label, icon, h, children }: { label: string; icon: React.ReactNode; h: number; children: React.ReactNode }) => (
    <div className="flex border-b border-ink-700/70" style={{ height: h }}>
      <div className="sticky left-0 z-20 shrink-0 bg-ink-850 border-r border-ink-700 flex items-center gap-1.5 px-2 text-2xs font-medium text-ink-300" style={{ width: HEAD_W }}>
        {icon}<span className="truncate">{label}</span>
      </div>
      <div className="relative flex-1" style={{ width }} onMouseDown={startScrub}>{children}</div>
    </div>
  );

  return (
    <div className="h-full flex flex-col min-h-0 bg-ink-900">
      <div className="flex items-center gap-2 px-2 h-9 border-b border-ink-700 shrink-0">
        <span className="nle-label pl-1">Timeline</span>
        <span className="text-2xs text-ink-400">{project.clips.length} clips · {fmtTime(total)}</span>
        {picked.size > 0 && !pendingClips && (
          <span className="flex items-center gap-1.5 text-2xs text-white bg-ink-700 rounded px-2 py-0.5" data-qa="tl-picked">
            {picked.size} selected
            <button data-qa="tl-delete" className="flex items-center gap-1 text-red-300 hover:text-red-200" onClick={deletePicked}><Trash2 size={11} /> Delete</button>
            <button className="text-ink-300 hover:text-white" onClick={() => setPicked(new Set())} title="Clear selection (Esc)"><X size={11} /></button>
          </span>
        )}
        {pendingClips && (
          <span className="flex items-center gap-1.5 text-2xs text-white bg-red-950/70 border border-red-700/60 rounded px-2 py-0.5" data-qa="tl-replace">
            Delete {pendingClips.length} picture{pendingClips.length === 1 ? '' : 's'}/video{pendingClips.length === 1 ? '' : 's'} and put in its place:
            {busy ? <span className="flex items-center gap-1"><Loader2 size={11} className="animate-spin" /> working…</span> : <>
              <button data-qa="tl-rep-image" className="flex items-center gap-1 text-sky-200 hover:text-white" onClick={() => runReplace('image')} title="A new free image that matches this segment's words"><ImagePlus size={11} /> New image</button>
              <button data-qa="tl-rep-video" className="flex items-center gap-1 text-sky-200 hover:text-white" onClick={() => runReplace('video')} title="A new free video clip that matches this segment's words"><Video size={11} /> New video</button>
              <button data-qa="tl-rep-files" className="flex items-center gap-1 text-sky-200 hover:text-white" onClick={() => runReplace('files')} title="Your own images/videos, used in order"><Upload size={11} /> My files…</button>
              <button data-qa="tl-rep-gap" className="text-ink-200 hover:text-white" onClick={() => runReplace('gap')} title="Nothing — the previous picture stays on screen longer">Nothing</button>
              <button className="text-ink-300 hover:text-white" onClick={() => setPendingClips(null)}><X size={11} /></button>
            </>}
          </span>
        )}
        <div className="ml-auto flex items-center gap-1">
          <IconBtn title="Zoom out" onClick={() => zoom(1 / 1.5)}><ZoomOut size={14} /></IconBtn>
          <input type="range" min={0} max={1} step={0.001} value={Math.log(pps / 0.5) / Math.log(400)}
            onChange={(e) => setPps(0.5 * Math.pow(400, parseFloat(e.target.value)))} className="nle-range w-28" aria-label="Timeline zoom" />
          <IconBtn title="Zoom in" onClick={() => zoom(1.5)}><ZoomIn size={14} /></IconBtn>
          <IconBtn title="Fit to window" onClick={fit}><Maximize size={14} /></IconBtn>
        </div>
      </div>
      <div ref={scrollRef} className="relative flex-1 min-h-0 overflow-auto select-none">
        <div className="relative" style={{ width: width + HEAD_W + 40 }}>
          {/* ruler */}
          <div className="flex h-6 sticky top-0 z-30 bg-ink-850 border-b border-ink-700">
            <div className="sticky left-0 z-20 shrink-0 bg-ink-850 border-r border-ink-700" style={{ width: HEAD_W }} />
            <div className="relative flex-1 cursor-col-resize" onMouseDown={startScrub}>
              {ticks.map((t) => (
                <div key={t} className="absolute top-0 h-full border-l border-ink-600" style={{ left: t * pps }}>
                  <span className="absolute left-1 top-0.5 text-2xs text-ink-400 font-mono">{fmtTime(t)}</span>
                </div>
              ))}
            </div>
          </div>

          <Row label="Video" icon={<Film size={12} />} h={TRACK_H.video}>
            {project.clips.map((c, i) => {
              if (!inView(c.start, c.start + c.duration)) return null;
              const sel = selection.mediaId === c.media.id;
              const url = c.isImage ? imageUrls.get(c.media.id) : undefined;
              const w = Math.max(2, c.duration * pps - 1);
              return (
                <div key={c.id} title={`Segment ${c.segmentIndex} · ${c.media.name} · ${c.duration.toFixed(2)}s${c.coveringMissing ? ' (extends previous image)' : ''}\nDrop a file here to replace`}
                  data-qa="tl-clip"
                  onMouseDown={(e) => { e.stopPropagation(); ph.seek(c.start + 0.001); onSelect({ mediaId: c.media.id }); pick(`clip:${c.segmentIndex}:${c.media.id}`, e); }}
                  onDragOver={(e) => { if (Array.from(e.dataTransfer.types || []).includes('Files')) e.preventDefault(); }}
                  onDrop={(e) => { const f = Array.from(e.dataTransfer.files); if (!f.length) return; e.preventDefault(); store.setSegmentOwnMedia(c.segmentIndex, f, e.shiftKey ? 'append' : 'replace'); }}
                  className={`absolute top-1 bottom-1 rounded overflow-hidden border cursor-pointer ${sel ? 'border-accent ring-1 ring-accent' : c.coveringMissing ? 'border-amber-500/60' : 'border-ink-500 hover:border-ink-300'} bg-ink-700${ring(`clip:${c.segmentIndex}:${c.media.id}`)}`}
                  style={{ left: c.start * pps, width: w }}>
                  {url && w > 14 && <div className="absolute inset-0 bg-repeat-x bg-contain opacity-80" style={{ backgroundImage: `url(${url})`, backgroundSize: 'auto 100%' }} />}
                  {!c.isImage && <div className="absolute inset-0 bg-sky-900/60" />}
                  {w > 22 && <span className="absolute left-1 top-0.5 text-2xs font-semibold text-white bg-black/60 rounded px-1">{c.segmentIndex}</span>}
                  {w > 70 && c.media.source && <span className="absolute right-1 bottom-0.5 text-2xs text-white/90 bg-black/70 rounded px-1">Free • {c.media.source.provider.replace(' Commons', '')}</span>}
                  {i > 0 && comp.transitions[c.media.id] && <span className="absolute left-0 top-0 bottom-0 w-1.5 bg-white/40" />}
                </div>
              );
            })}
          </Row>

          <Row label="Templates" icon={<LayoutTemplate size={12} />} h={TRACK_H.template * tplLanes.n - (tplLanes.n - 1) * 6}>
            {(project.templateInstances || []).map((t) => inView(t.start, t.start + t.duration) && (
              <div key={t.id} data-qa="tl-tpl" title={`${templateDef(t.templateId)?.name}${t.detected ? ' · auto-detected ' + t.detected : t.auto ? ' · from video style' : ''}\nCtrl/Shift+click to select several · Delete key removes`}
                onMouseDown={(e) => { e.stopPropagation(); ph.seek(t.start + 0.01); if (!(e.ctrlKey || e.metaKey || e.shiftKey)) onSelect({ templateId: t.id }); pick(`tpl:${t.id}`, e); }}
                className={`absolute h-[18px] rounded px-1.5 flex items-center text-2xs font-medium truncate cursor-pointer ${selection.templateId === t.id ? 'bg-accent text-white' : t.detected ? 'bg-teal-900/70 text-teal-100 hover:bg-teal-800' : 'bg-violet-900/70 text-violet-100 hover:bg-violet-800'}${ring(`tpl:${t.id}`)}`}
                style={{ left: t.start * pps, width: Math.max(4, t.duration * pps - 1), top: 4 + (tplLanes.lane.get(t.id) || 0) * 20 }}>
                {templateDef(t.templateId)?.name}
              </div>
            ))}
          </Row>

          <Row label="Captions" icon={<CaptionsIcon size={12} />} h={TRACK_H.captions}>
            {project.captions?.enabled && comp.captionLines.map((l) => inView(l.start, l.end) && (
              <div key={l.index} data-qa="tl-cap" onMouseDown={(e) => { e.stopPropagation(); ph.seek(l.start + 0.01); pick(`cap:${l.start}`, e); }}
                className={`absolute top-1 bottom-1 rounded-sm bg-amber-500/25 border border-amber-500/40 px-1 text-2xs text-amber-100 truncate cursor-pointer${ring(`cap:${l.start}`)}`}
                style={{ left: l.start * pps, width: Math.max(2, (l.end - l.start) * pps - 1) }} title={l.text}>{(l.end - l.start) * pps > 30 ? l.text : ''}</div>
            ))}
            {!project.captions?.enabled && <span className="absolute left-2 top-1 text-2xs text-ink-500">Captions off — enable in the Captions tab</span>}
            {project.captions?.enabled && !comp.captionLines.length && <span className="absolute left-2 top-1 text-2xs text-amber-400/80">No caption words yet — Captions tab → “Transcribe for captions”</span>}
          </Row>

          <Row label="Voiceover" icon={<Mic size={12} />} h={TRACK_H.voice}>
            <div className="absolute inset-y-1 left-0 rounded-sm bg-emerald-900/40 border border-emerald-700/50" style={{ width: total * pps }} />
            {(project.audioPartDurations || []).length > 1 && (project.audioPartDurations || []).slice(0, -1).reduce<number[]>((acc, d) => [...acc, (acc[acc.length - 1] || 0) + d], []).map((x, i) => (
              <div key={i} className="absolute inset-y-0 w-px bg-emerald-300/60" style={{ left: x * pps }} />
            ))}
            {cuts.map((c, i) => inView(c.start, c.end) && (
              <div key={i} className="absolute inset-y-1 bg-red-500/40 border-x border-red-400/70" title={`Removed pause ${(c.end - c.start).toFixed(2)}s`}
                style={{ left: c.start * pps, width: Math.max(1, (c.end - c.start) * pps) }} />
            ))}
          </Row>

          <Row label="Music" icon={<Music size={12} />} h={TRACK_H.music}>
            {music ? (
              <div onMouseDown={(e) => { e.stopPropagation(); pick('music', e); }} className={`absolute inset-y-1 left-0 rounded-sm bg-sky-900/50 border border-sky-700/60 px-2 text-2xs text-sky-100 flex items-center truncate cursor-pointer${ring('music')}`} style={{ width: total * pps }}>
                {music} · {Math.round((project.audioMix?.musicVolume ?? 0.25) * 100)}%{project.audioMix?.duck !== false ? ' · auto-duck' : ''}
              </div>
            ) : <span className="absolute left-2 top-1 text-2xs text-ink-500">No music — add one in the Audio tab</span>}
          </Row>

          <Row label="SFX" icon={<Zap size={12} />} h={TRACK_H.sfx}>
            {comp.sfx.map((e, i) => inView(e.time, e.time) && (
              <div key={i} data-qa="tl-sfx" onMouseDown={(ev) => { ev.stopPropagation(); pick(`sfx:${e.time}`, ev); }}
                className={`absolute top-1/2 w-2.5 h-2.5 -ml-1 -mt-1 rotate-45 bg-pink-400 cursor-pointer${ring(`sfx:${e.time}`)}`} style={{ left: e.time * pps }} title={`${sfxName(String(e.kind))} — click to select, Delete to remove`} />
            ))}
            {manualSfx.map((e) => inView(e.time, e.time) && (
              <button key={e.id} onMouseDown={(ev) => { ev.stopPropagation(); pick(`msfx:${e.id}`, ev); }} onDoubleClick={() => removeManualSfx(e.id)}
                className={`absolute top-0.5 -ml-1.5 w-3 h-3 rotate-45 bg-white border border-pink-500${ring(`msfx:${e.id}`)}`} style={{ left: e.time * pps }} title={`${sfxName(e.kind)} — click to select, Delete to remove`} />
            ))}
          </Row>

          <div ref={playheadRef} className="absolute top-0 bottom-0 left-0 z-40 w-px bg-red-500 pointer-events-none" style={{ transform: `translateX(${HEAD_W}px)` }}>
            <div className="absolute -top-0 -left-1.5 w-3 h-3 bg-red-500 rotate-45 -translate-y-1.5" />
          </div>
        </div>
      </div>
    </div>
  );
}
