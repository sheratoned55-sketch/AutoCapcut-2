// Export through FFmpeg (desktop app): the fastest, most reliable path.
//
//   render workers (every CPU core) ── YUV frames ──► this loop (in order)
//        ──► main process ──► FFmpeg ──► Intel Quick Sync / NVENC / AMF / x264
//
// Audio is mixed first into a temporary file; FFmpeg muxes it with the video
// in one pass. FFmpeg encodes every frame it is given — constant frame rate,
// nothing dropped — and the main window only forwards finished frames.
import type { VideoExportInput, TimelineRenderCtx, DrawSource } from './render';
import { RESOLUTIONS, frameDims, renderTimelineFrame, clipAt, seekVideo } from './render';
import { canvasToI420 } from './yuv';
import type { GpuYuv } from './gpuyuv';

export interface FfmpegBridge {
  ffxAvailable: () => Promise<boolean>;
  ffxProbe: (W: number, H: number, fps: number) => Promise<{ encoder: string; label: string; hw: boolean; ok: boolean; fps: number; error: string }[]>;
  ffxAudioOpen: () => Promise<string>;
  ffxAudioWrite: (file: string, chunk: Uint8Array) => Promise<boolean>;
  ffxStart: (o: { filename: string; W: number; H: number; fps: number; encoder: string; bitrate: number; audio: { file: string; sampleRate: number; channels: number } | null; mode?: 'fast' | 'balanced' | 'quality' }) => Promise<string>;
  ffxFrame: (data: Uint8Array) => Promise<boolean>;
  ffxFinish: () => Promise<{ ok: boolean; path?: string; error?: string }>;
  ffxAbort: (o?: { audioFile?: string }) => Promise<boolean>;
}

export type FfxPref = 'auto' | 'hardware' | 'software';

/** Pick the encoder: the PC's video engine when it works, else x264 (all cores). */
export async function pickFfmpegEncoder(bridge: FfmpegBridge, W: number, H: number, fps: number, pref: FfxPref, avoid: string[] = []) {
  const list = await bridge.ffxProbe(W, H, fps);
  const ok = list.filter((e) => e.ok && !avoid.includes(e.encoder));
  const hw = ok.filter((e) => e.hw);
  const sw = ok.find((e) => e.encoder === 'libx264');
  const chosen = pref === 'software' ? sw : hw[0] || sw;
  return { chosen: chosen || null, all: list };
}

/** Time spent in each stage of an export (milliseconds) — shown in the log and in Last export. */
export interface ExportProfile { audio: number; start: number; sources: number; draw: number; convert: number; workerWait: number; gpuWait: number; encodeWait: number; finish: number; total: number; framesDrawnHere: number; framesFromWorkers: number }

export async function exportWithFfmpeg(input: VideoExportInput & { bridge: FfmpegBridge; filename: string; encoder: string; encoderLabel: string; gpuYuv?: GpuYuv | null }): Promise<{ path: string; frames: number; seconds: number; profile: ExportProfile }> {
  const { bridge, settings, clips, videoElements } = input;
  const fps = settings.fps;
  const { w: W, h: H } = frameDims(settings.resolution, settings.aspectRatio || '16:9');
  const srcTotal = Math.max(input.audioDuration, clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0));
  const remap = input.remap && !input.remap.identity ? input.remap : null;
  const total = remap ? remap.outDuration : srcTotal;
  if (total <= 0) throw new Error('Nothing to export — the timeline is empty.');
  const totalFrames = Math.max(1, Math.ceil(total * fps));
  const bitrate = Math.round(RESOLUTIONS[settings.resolution].bitrate * (fps > 30 ? 1.5 : 1));
  const report = (f: number, m: string) => input.onProgress?.(Math.max(0, Math.min(1, f)), m);
  const checkCancel = () => { if (input.signal?.cancelled) throw new Error('Export cancelled'); };
  const t0 = performance.now();
  const prof: ExportProfile = { audio: 0, start: 0, sources: 0, draw: 0, convert: 0, workerWait: 0, gpuWait: 0, encodeWait: 0, finish: 0, total: 0, framesDrawnHere: 0, framesFromWorkers: 0 };
  let mark = t0;
  const lap = (k: 'audio' | 'start' | 'sources' | 'draw' | 'convert' | 'workerWait' | 'gpuWait' | 'encodeWait' | 'finish') => { const n = performance.now(); prof[k] += n - mark; mark = n; };

  // ── 1. Audio → temporary PCM file (mixed once, fast) ──
  let audio: { file: string; sampleRate: number; channels: number } | null = null;
  const hasAudio = !!input.mixerFactory || !!(input.audioBuffer && input.audioBuffer.length);
  let audioFile: string | undefined;
  try {
    if (hasAudio) {
      const sampleRate = input.audioBuffer?.sampleRate || 48000;
      const channels = 2;
      audioFile = await bridge.ffxAudioOpen();
      const mixer = input.mixerFactory ? input.mixerFactory(sampleRate, channels) : null;
      const src = input.audioBuffer;
      const totalSamples = mixer ? mixer.totalSamples : (remap ? Math.round(total * sampleRate) : src!.length);
      const vol = settings.audioVolume ?? 1;
      const block = sampleRate * 4;
      for (let off = 0; off < totalSamples; off += block) {
        checkCancel();
        const n = Math.min(block, totalSamples - off);
        const pcm = new Int16Array(n * channels);
        if (mixer) {
          const planar = mixer.render(off, n);
          for (let i = 0; i < n; i++) for (let c = 0; c < channels; c++) {
            const s = planar[c * n + i];
            pcm[i * channels + c] = s >= 1 ? 32767 : s <= -1 ? -32768 : Math.round(s * 32767);
          }
        } else if (src) {
          const chs = Math.min(2, src.numberOfChannels);
          for (let c = 0; c < channels; c++) {
            const d = src.getChannelData(Math.min(c, chs - 1));
            for (let i = 0; i < n; i++) {
              const s = (d[off + i] || 0) * vol;
              pcm[i * channels + c] = s >= 1 ? 32767 : s <= -1 ? -32768 : Math.round(s * 32767);
            }
          }
        }
        await bridge.ffxAudioWrite(audioFile, new Uint8Array(pcm.buffer));
        report(0.02 + (off / totalSamples) * 0.06, 'Mixing audio…');
      }
      audio = { file: audioFile, sampleRate, channels };
    }
    lap('audio');

    // ── 2. Start FFmpeg ──
    checkCancel();
    const outPath = await bridge.ffxStart({ filename: input.filename, W, H, fps, encoder: input.encoder, bitrate, audio, mode: settings.mode || 'balanced' });
    lap('start');

    // ── 3. Frames: from the render workers, or drawn here when a video clip is on screen ──
    const frameSource = input.frameSourceFactory ? await input.frameSourceFactory(totalFrames, W, H, fps) : null;
    // Direct engine: every frame is drawn by the graphics chip, exactly like the
    // preview, and converted to YUV there; read-back is pipelined one frame behind.
    const gy = frameSource ? null : input.gpuYuv || null;
    let canvas: OffscreenCanvas | HTMLCanvasElement | null = null;
    let ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null = null;
    let rc: TimelineRenderCtx | null = null;
    const scratch: { buf: Uint8Array | null } = { buf: null };
    const drawHere = async (i: number): Promise<Uint8Array | null> => {
      if (!ctx) {
        canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W, H) : Object.assign(document.createElement('canvas'), { width: W, height: H });
        ctx = (canvas as any).getContext('2d', gy ? { alpha: false } : { alpha: false, willReadFrequently: true });
        (ctx as any).imageSmoothingEnabled = true; (ctx as any).imageSmoothingQuality = 'medium';
        const getSource = (id: string): DrawSource | null => input.imageBitmaps.get(id) || videoElements?.get(id) || null;
        rc = input.renderCtxFactory ? input.renderCtxFactory(getSource, W, H) : { clips, animCfgs: input.clipAnimations, transitions: input.transitions || {}, getSource, W, H, fit: settings.imageFit || 'cover' };
      }
      const time = remap ? remap.outToSrc(i / fps) : i / fps;
      const cur = clipAt(clips, time);
      if (cur && !cur.isImage) {
        const v = videoElements?.get(cur.media.id);
        if (v) { const target = cur.sourceTrimStart + (time - cur.start); if (Math.abs(v.currentTime - target) > 0.5 / fps) await seekVideo(v, target); }
      }
      const pf = input.beforeFrame?.(time);
      if (pf) await pf;
      lap('sources');
      renderTimelineFrame(ctx!, time, rc!);
      lap('draw');
      prof.framesDrawnHere++;
      if (gy) { gy.submit(canvas!); lap('convert'); return null; }
      const out = canvasToI420(canvas!, ctx!, W, H, scratch);
      lap('convert');
      return out;
    };

    const inflight: Promise<boolean>[] = [];
    let lastReport = 0;
    for (let i = 0; i < totalFrames; i++) {
      checkCancel();
      mark = performance.now();
      let data: Uint8Array | null = frameSource ? await frameSource.next(i) : null;
      if (data) { prof.framesFromWorkers++; lap('workerWait'); }
      if (!data) data = await drawHere(i);
      if (!data && gy && gy.pending >= 2) { data = await gy.collect(); lap('gpuWait'); }
      if (data) {
        inflight.push(bridge.ffxFrame(data));
        if (inflight.length >= 6) await inflight.shift();
        lap('encodeWait');
      }
      const now = performance.now();
      if (now - lastReport > 400) {
        lastReport = now;
        const el = (now - t0) / 1000, rate = (i + 1) / Math.max(0.001, el);
        const left = Math.max(0, Math.round((totalFrames - i - 1) / rate));
        report(0.1 + (i / totalFrames) * 0.88, `Rendering — frame ${i + 1}/${totalFrames} · speed ${rate.toFixed(0)} frames/s (video ${fps} fps) · ${input.encoderLabel} · ~${left >= 3600 ? `${Math.floor(left / 3600)} h ${Math.floor((left % 3600) / 60)} min` : left >= 60 ? `${Math.floor(left / 60)} min ${left % 60}s` : `${left}s`} left`);
      }
    }
    mark = performance.now();
    while (gy && gy.pending) inflight.push(bridge.ffxFrame(await gy.collect()));
    await Promise.all(inflight);
    gy?.dispose();
    lap('encodeWait');

    // ── 4. Finish ──
    report(0.99, 'Finishing the MP4…');
    const res = await bridge.ffxFinish();
    if (!res.ok) throw new Error(`FFMPEG_FAILED: ${res.error || 'unknown error'}`);
    lap('finish');
    prof.total = performance.now() - t0;
    return { path: res.path || outPath, frames: totalFrames, seconds: (performance.now() - t0) / 1000, profile: prof };
  } catch (e) {
    try { await bridge.ffxAbort({ audioFile }); } catch { /* ignore */ }
    throw e;
  }
}
