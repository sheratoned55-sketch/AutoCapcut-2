import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Play, Pause, SkipBack, SkipForward, Rewind, FastForward, Grid3x3, Camera, Maximize2, Loader2 } from 'lucide-react';
import { useStore } from '../../store';
import { Clip, Project } from '../../types';
import { buildPartOffsets } from '../../lib/audio';
import { frameDims, renderTimelineFrame, clipAt, type DrawSource } from '../../lib/render';
import { composeProject, buildRenderCtx, templatePhotoIds, findMedia } from '../../lib/compose';
import { duckEnvelope, synthSfx, TimeRemap, DEFAULT_AUDIO_MIX, SfxKind } from '../../lib/audiomix';
import { resolveMediaBlob } from '../EditorScreen';
import { usePlayhead } from './playhead';
import { IconBtn, Segmented, fmtTimecode } from '../ui';

const PREVIEW_W = 960;

export function Monitor() {
  const store = useStore();
  const project = store.currentProject!;
  const ph = usePlayhead();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const musicRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [safe, setSafe] = useState(false);
  const [partUrls, setPartUrls] = useState<string[]>([]);
  const [timeLabel, setTimeLabel] = useState(0);
  const [busy, setBusy] = useState(false);

  const ratio = project.videoExport?.aspectRatio || '16:9';
  // Full HD: in full screen (for watching / screen recording) or when "HD" is on
  const [full, setFull] = useState(false);
  const [hd, setHd] = useState(false);
  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement && document.fullscreenElement === canvasRef.current);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  const big = full || hd;
  const dims = frameDims(big ? '1080p' : '720p', ratio);
  const scale = big ? 1 : Math.min(1, PREVIEW_W / Math.max(dims.w, dims.h));
  const W = Math.round(dims.w * scale), H = Math.round(dims.h * scale);

  // Compose (memoised on the parts of the project that affect rendering).
  const comp = useMemo(() => composeProject(project, store.settings?.captionPresets || []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [project.clips, project.transcript, project.segments, project.captions, project.templateInstances, project.grade, project.autoAnimation, project.audioMix, project.silence, project.transitions, project.templateLook, store.settings?.captionPresets]);
  const srcRemap = useMemo(() => new TimeRemap(project.audioDuration || 0), [project.audioDuration]);
  const mix = { ...DEFAULT_AUDIO_MIX, ...(project.audioMix || {}), sfx: { ...DEFAULT_AUDIO_MIX.sfx, ...(project.audioMix?.sfx || {}) } };
  const duck = useMemo(() => duckEnvelope(project.transcript || [], srcRemap, mix.duckStrength, mix.duck),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [project.transcript, srcRemap, mix.duckStrength, mix.duck]);

  // Refs read by the draw loop
  const timeRef = useRef(0);
  const dirtyRef = useRef(true);
  const projRef = useRef<Project>(project); projRef.current = project;
  const compRef = useRef(comp); compRef.current = comp;
  const rcCache = useRef<{ p: Project; comp: typeof comp; w: number; h: number; ctx: ReturnType<typeof buildRenderCtx> } | null>(null);
  useEffect(() => { dirtyRef.current = true; }, [comp, project.clipAnimations, project.videoExport, W, H]);

  // ─── Bitmaps: windowed, downscaled decode (low RAM) ───
  const cache = useRef<Map<string, DrawSource>>(new Map());
  const loading = useRef<Set<string>>(new Set());
  const ensureAround = useCallback((t: number) => {
    const clips = projRef.current.clips;
    if (!clips.length) return;
    const cur = clipAt(clips, t);
    const idx = cur ? clips.indexOf(cur) : 0;
    const want = new Set<string>();
    for (let k = Math.max(0, idx - 2); k <= Math.min(clips.length - 1, idx + 4); k++) if (clips[k].isImage) want.add(clips[k].media.id);
    // templates may reference the clip after the current one too — covered by idx+4;
    // photo slots of nearby templates can point anywhere (picked images / uploads)
    for (const id of templatePhotoIds(projRef.current, t - 1, t + 6)) {
      const m = id.startsWith('blob:') ? null : findMedia(projRef.current, id);
      if (id.startsWith('blob:') || (m && m.kind === 'image')) want.add(id);
    }
    for (const [id, bmp] of cache.current) {
      if (!want.has(id) && cache.current.size > 10) { (bmp as any).close?.(); cache.current.delete(id); }
    }
    for (const id of want) {
      if (cache.current.has(id) || loading.current.has(id)) continue;
      const media = id.startsWith('blob:') ? null : findMedia(projRef.current, id);
      if (!media && !id.startsWith('blob:')) continue;
      loading.current.add(id);
      const blobP: Promise<Blob | null> = media ? resolveMediaBlob(projRef.current, media)
        : import('../../lib/db').then(async ({ getBlob }) => (await getBlob(id.slice(5))) || null);
      blobP.then(async (blob) => {
        if (!blob) return;
        try {
          const bmp = await createImageBitmap(blob, { resizeWidth: Math.max(W, H) * 1.25 | 0, resizeQuality: 'high' } as any);
          cache.current.set(id, bmp);
          dirtyRef.current = true;
        } catch { /* undecodable */ }
      }).finally(() => loading.current.delete(id));
    }
  }, [W, H]);
  useEffect(() => () => { cache.current.forEach((b) => (b as any).close?.()); cache.current.clear(); }, [project.id]);
  // Preview size changed (Full HD on/off): reload the pictures at the new size so they stay sharp
  useEffect(() => {
    cache.current.forEach((b) => (b as any).close?.()); cache.current.clear();
    ensureAround(timeRef.current);
    dirtyRef.current = true;
  }, [W, H, ensureAround]);
  // Clips changed (auto build, re-fetch, replace) → reload sources around the playhead.
  useEffect(() => {
    const ids = new Set([...project.clips.map((c) => c.media.id), ...templatePhotoIds(project)]);
    for (const [id, b] of cache.current) if (!ids.has(id)) { (b as any).close?.(); cache.current.delete(id); }
    ensureAround(timeRef.current);
    dirtyRef.current = true;
  }, [project.clips, project.templateInstances, ensureAround]);

  // ─── Audio parts ───
  const partDurations = project.audioPartDurations?.length ? project.audioPartDurations : [project.audioDuration];
  const offsets = useMemo(() => buildPartOffsets(partDurations), [partDurations]);
  const partRef = useRef(0);
  useEffect(() => {
    let alive = true;
    const urls: string[] = [];
    (async () => {
      const { getBlob, getHandle } = await import('../../lib/db');
      const { verifyPermission } = await import('../../lib/fs');
      for (const part of project.folders.audioParts) {
        let blob: Blob | null = null;
        if (part.blobId) blob = (await getBlob(part.blobId)) || null;
        else if (part.handleId) {
          const hnd = await getHandle(part.handleId) as FileSystemFileHandle | undefined;
          if (hnd && await verifyPermission(hnd)) blob = await hnd.getFile();
        }
        if (blob) urls.push(URL.createObjectURL(blob));
      }
      if (alive) setPartUrls(urls);
    })();
    return () => { alive = false; urls.forEach((u) => URL.revokeObjectURL(u)); };
  }, [project.id, project.folders.audioParts]);

  // Music element
  const [musicUrl, setMusicUrl] = useState<string | null>(null);
  useEffect(() => {
    let url: string | null = null;
    (async () => {
      if (!mix.musicBlobId) { setMusicUrl(null); return; }
      const { getBlob } = await import('../../lib/db');
      const b = await getBlob(mix.musicBlobId);
      if (b) { url = URL.createObjectURL(b); setMusicUrl(url); }
    })();
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [mix.musicBlobId]);

  // SFX (Web Audio, synthesized in-app)
  const actx = useRef<AudioContext | null>(null);
  const sfxBufs = useRef<Map<string, AudioBuffer>>(new Map());
  const playSfx = (kind: SfxKind | string) => {
    try {
      if (!actx.current) actx.current = new AudioContext();
      const ac = actx.current;
      let b = sfxBufs.current.get(kind);
      if (!b) {
        const data = synthSfx(kind, ac.sampleRate);
        b = ac.createBuffer(1, data.length, ac.sampleRate);
        b.getChannelData(0).set(data);
        sfxBufs.current.set(kind, b);
      }
      const src = ac.createBufferSource();
      const g = ac.createGain();
      g.gain.value = mix.sfx.volume;
      src.buffer = b; src.connect(g); g.connect(ac.destination); src.start();
    } catch { /* audio not available */ }
  };

  const toLocal = useCallback((t: number) => {
    for (let i = 0; i < offsets.length; i++) {
      const end = offsets[i] + (partDurations[i] || 0);
      if (t < end || i === offsets.length - 1) return { part: i, local: Math.max(0, t - offsets[i]) };
    }
    return { part: 0, local: t };
  }, [offsets, partDurations]);

  const loadPart = useCallback((part: number, local: number) => {
    const a = audioRef.current;
    if (!a || !partUrls[part]) return;
    if (partRef.current !== part || !a.src || a.src !== partUrls[part]) { a.src = partUrls[part]; partRef.current = part; }
    try { a.currentTime = local; } catch { /* not ready */ }
  }, [partUrls]);

  const syncVideo = (t: number, force = false) => {
    const clip = clipAt(projRef.current.clips, t);
    const v = videoRef.current;
    if (!clip || clip.isImage || !v) return;
    const key = clip.media.id;
    if (v.dataset.mid !== key) {
      v.dataset.mid = key;
      resolveMediaBlob(projRef.current, clip.media).then((b) => {
        if (!b || v.dataset.mid !== key) return;
        if (v.src) URL.revokeObjectURL(v.src);
        v.src = URL.createObjectURL(b);
        v.currentTime = clip.sourceTrimStart + (timeRef.current - clip.start);
        if (playingRef.current) v.play().catch(() => {});
      });
      return;
    }
    const expect = clip.sourceTrimStart + (t - clip.start);
    if (force || Math.abs(v.currentTime - expect) > 0.3) { try { v.currentTime = expect; } catch { /* */ } }
  };

  const playingRef = useRef(false);
  const seek = useCallback((t: number) => {
    const total = projRef.current.audioDuration || 0;
    const tt = Math.max(0, Math.min(total, t));
    timeRef.current = tt;
    const { part, local } = toLocal(tt);
    loadPart(part, local);
    if (musicRef.current && musicRef.current.duration) musicRef.current.currentTime = tt % musicRef.current.duration;
    syncVideo(tt, true);
    ensureAround(tt);
    dirtyRef.current = true;
    setTimeLabel(tt);
    ph.publish(tt, playingRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toLocal, loadPart, ensureAround, ph]);

  const toggle = useCallback(() => {
    const a = audioRef.current;
    if (!a) return;
    if (playingRef.current) {
      a.pause(); videoRef.current?.pause(); musicRef.current?.pause();
      playingRef.current = false; setPlaying(false);
      ph.publish(timeRef.current, false);
    } else {
      const { part, local } = toLocal(timeRef.current);
      loadPart(part, local);
      a.play().catch(() => {});
      if (musicRef.current && musicUrl) { musicRef.current.currentTime = timeRef.current % (musicRef.current.duration || 1e9); musicRef.current.play().catch(() => {}); }
      videoRef.current?.play().catch(() => {});
      playingRef.current = true; setPlaying(true);
    }
  }, [toLocal, loadPart, ph, musicUrl]);

  useEffect(() => { ph.bind({ seek, toggle }); }, [ph, seek, toggle]);

  // ─── Playback clock + draw loop ───
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { alpha: false });
    if (!canvas || !ctx) return;
    let raf = 0, lastLabel = 0, lastT = timeRef.current;
    const getSource = (id: string): DrawSource | null => {
      const v = videoRef.current;
      if (v && v.dataset.mid === id && v.readyState >= 2) return v;
      return cache.current.get(id) || null;
    };
    const tick = () => {
      const a = audioRef.current;
      if (playingRef.current && a) {
        let t = offsets[partRef.current] + a.currentTime;
        // gapless multi-part
        const pd = partDurations[partRef.current] || 0;
        if (a.currentTime >= pd - 0.04 && partRef.current < partUrls.length - 1) {
          loadPart(partRef.current + 1, 0); a.play().catch(() => {});
          t = offsets[partRef.current];
        }
        // silence remover preview: hop over removed pauses
        const skip = compRef.current.remap.skipTarget(t);
        if (skip !== null && skip > t) { const { part, local } = toLocal(skip); loadPart(part, local); a.play().catch(() => {}); t = skip; }
        // SFX crossing
        for (const e of compRef.current.sfx) if (e.time > lastT && e.time <= t && t - lastT < 0.5) playSfx(e.kind);
        // music ducking
        if (musicRef.current) musicRef.current.volume = Math.max(0, Math.min(1, mix.musicVolume * (duck[Math.min(duck.length - 1, Math.floor(t / 0.02))] ?? 1)));
        if (a.ended || t >= (projRef.current.audioDuration || 0)) {
          playingRef.current = false; setPlaying(false); musicRef.current?.pause();
        }
        timeRef.current = t;
        lastT = t;
        syncVideo(t);
        ensureAround(t);
        ph.publish(t, playingRef.current);
        dirtyRef.current = true;
        const now = performance.now();
        if (now - lastLabel > 200) { lastLabel = now; setTimeLabel(t); }
      } else lastT = timeRef.current;
      const vActive = videoRef.current && !videoRef.current.paused;
      // Draw only when something changed (time moved, edit, new image) or a video is
      // playing — an idle editor uses ~0% CPU (frees the CPU for transcription/export).
      if (dirtyRef.current || vActive) {
        const p = projRef.current;
        if (p.clips.length) {
          // build the render context only when the project / size changed — not every frame
          const rc = rcCache.current;
          if (!rc || rc.p !== p || rc.comp !== compRef.current || rc.w !== canvas.width || rc.h !== canvas.height) {
            rcCache.current = { p, comp: compRef.current, w: canvas.width, h: canvas.height, ctx: buildRenderCtx(p, compRef.current, getSource, canvas.width, canvas.height) };
          }
          renderTimelineFrame(ctx, timeRef.current, rcCache.current!.ctx);
        }
        else { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
        dirtyRef.current = playingRef.current; // keep drawing while playing; idle frames draw once
      }
      raf = requestAnimationFrame(tick);
    };
    ensureAround(timeRef.current);
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offsets, partUrls, W, H, duck, mix.musicVolume]);

  // Keyboard: space = play/pause, ←/→ = 1s (Shift = 5s)
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') { e.preventDefault(); toggle(); }
      else if (e.key === 'ArrowLeft') seek(timeRef.current - (e.shiftKey ? 5 : 1));
      else if (e.key === 'ArrowRight') seek(timeRef.current + (e.shiftKey ? 5 : 1));
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [toggle, seek]);

  const jumpClip = (dir: -1 | 1) => {
    const clips = project.clips;
    const cur = clipAt(clips, timeRef.current + 0.001);
    const i = cur ? clips.indexOf(cur) : 0;
    const target = clips[Math.max(0, Math.min(clips.length - 1, i + dir))];
    if (target) seek(target.start + 0.001);
  };

  // Thumbnail grab: full-res render of the current frame → PNG
  const grabThumbnail = async () => {
    setBusy(true);
    try {
      const d = frameDims('1080p', ratio);
      const c = document.createElement('canvas');
      c.width = d.w; c.height = d.h;
      const g = c.getContext('2d')!;
      const t = timeRef.current;
      const near = project.clips.filter((cl: Clip) => cl.isImage && Math.abs(cl.start - t) < 30);
      const full = new Map<string, DrawSource>();
      for (const cl of near) {
        const b = await resolveMediaBlob(project, cl.media);
        if (b) { try { full.set(cl.media.id, await createImageBitmap(b)); } catch { /* */ } }
      }
      renderTimelineFrame(g, t, buildRenderCtx(project, comp, (id) => full.get(id) || cache.current.get(id) || null, d.w, d.h));
      full.forEach((b) => (b as any).close?.());
      const url = c.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url; a.download = `${project.name.replace(/[^a-zA-Z0-9 _-]/g, '') || 'thumbnail'}_${Math.floor(t)}s.png`; a.click();
      store.addLog(`Thumbnail saved (${d.w}×${d.h}) at ${t.toFixed(1)}s`);
    } finally { setBusy(false); }
  };

  const setRatio = (r: '16:9' | '9:16' | '1:1') => {
    const ve = project.videoExport || { resolution: '1080p', fps: 30, aspectRatio: '16:9', imageFit: 'cover' };
    store.updateProject({ videoExport: { ...ve, aspectRatio: r } });
  };

  const total = project.audioDuration || 0;
  const outTotal = comp.remap.outDuration;
  return (
    <div className="h-full flex flex-col min-h-0 bg-ink-950">
      <div className="flex items-center justify-between px-3 h-9 border-b border-ink-700 shrink-0">
        <span className="nle-label">Program Monitor</span>
        <div className="flex items-center gap-1">
          <Segmented size="sm" value={(['16:9', '9:16', '1:1'].includes(ratio) ? ratio : '16:9') as '16:9' | '9:16' | '1:1'}
            options={[{ value: '16:9', label: '16:9' }, { value: '9:16', label: '9:16' }, { value: '1:1', label: '1:1' }]} onChange={setRatio} />
          <IconBtn title="Safe margins" active={safe} onClick={() => setSafe(!safe)}><Grid3x3 size={15} /></IconBtn>
          <IconBtn title="Grab thumbnail (PNG)" onClick={grabThumbnail} disabled={busy || !project.clips.length}>{busy ? <Loader2 size={15} className="animate-spin" /> : <Camera size={15} />}</IconBtn>
          <button data-qa="monitor-hd" title="Full HD preview (1920×1080) — sharper, uses a bit more power" onClick={() => setHd(!hd)}
            className={`text-2xs font-semibold px-1.5 py-0.5 rounded border ${hd ? 'border-accent text-white bg-accent-soft' : 'border-ink-600 text-ink-300 hover:text-white'}`}>HD</button>
          <IconBtn title="Full screen in Full HD (double-click the picture; Esc to leave) — good for screen recording" onClick={() => canvasRef.current?.requestFullscreen?.()}><Maximize2 size={15} /></IconBtn>
        </div>
      </div>
      <div className="flex-1 min-h-0 flex items-center justify-center p-3">
        <div className="relative max-w-full max-h-full" style={{ aspectRatio: `${W}/${H}`, height: '100%' }}>
          <canvas ref={canvasRef} width={W} height={H} className="w-full h-full bg-black rounded-sm" style={{ objectFit: 'contain' }} onClick={toggle}
            onDoubleClick={() => (document.fullscreenElement ? document.exitFullscreen() : canvasRef.current?.requestFullscreen?.())} />
          {safe && (
            <div className="pointer-events-none absolute inset-0">
              <div className="absolute border border-white/30" style={{ inset: '5%' }} />
              <div className="absolute border border-dashed border-accent/60" style={{ inset: '10%' }} />
              <div className="absolute left-1/2 top-0 bottom-0 w-px bg-white/10" />
              <div className="absolute top-1/2 left-0 right-0 h-px bg-white/10" />
            </div>
          )}
          {!project.clips.length && (
            <div className="absolute inset-0 flex items-center justify-center text-ink-400 text-sm text-center px-6">
              {project.processed ? 'Timeline is empty.' : 'Process the project (or run Auto build) to see the preview.'}
            </div>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2 px-3 h-11 border-t border-ink-700 shrink-0">
        <span className="font-mono text-xs text-accent tabular-nums w-24">{fmtTimecode(timeLabel)}</span>
        <div className="flex-1 flex items-center justify-center gap-1">
          <IconBtn title="Previous clip" onClick={() => jumpClip(-1)}><SkipBack size={15} /></IconBtn>
          <IconBtn title="Back 5s" onClick={() => seek(timeRef.current - 5)}><Rewind size={15} /></IconBtn>
          <button onClick={toggle} title="Play / Pause (Space)" className="w-9 h-9 rounded-full bg-white text-ink-900 flex items-center justify-center hover:bg-ink-100">
            {playing ? <Pause size={16} /> : <Play size={16} className="ml-0.5" />}
          </button>
          <IconBtn title="Forward 5s" onClick={() => seek(timeRef.current + 5)}><FastForward size={15} /></IconBtn>
          <IconBtn title="Next clip" onClick={() => jumpClip(1)}><SkipForward size={15} /></IconBtn>
        </div>
        <span className="font-mono text-xs text-ink-300 tabular-nums w-24 text-right" title={outTotal < total - 0.05 ? `Exported length after silence removal: ${fmtTimecode(outTotal)}` : undefined}>
          {fmtTimecode(total)}{outTotal < total - 0.05 && <span className="text-emerald-400"> ✂</span>}
        </span>
      </div>
      <audio ref={audioRef} preload="auto" onEnded={() => {
        if (partRef.current < partUrls.length - 1) { loadPart(partRef.current + 1, 0); audioRef.current?.play().catch(() => {}); }
      }} />
      <audio ref={musicRef} src={musicUrl || undefined} loop preload="auto" />
      <video ref={videoRef} className="hidden" muted playsInline preload="auto" />
    </div>
  );
}
