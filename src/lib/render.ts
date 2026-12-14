import { Muxer, ArrayBufferTarget, StreamTarget } from 'mp4-muxer';
import { Clip, ClipAnimationConfig, ClipTransition, VideoExportSettings, ResolutionPreset, AspectRatio, ImageFit } from '../types';
import { computeTransform, FrameTransform, hasAnimation } from './animations';
import { transitionLayers, transitionFlash, maskPath, TRANS_NONE_ID } from './transitions';

// ─────────────────────────────────────────────────────────────────
// Canvas renderer + standalone MP4 exporter.
//
// The whole point: render the slideshow + animations ourselves, so the app
// produces a finished MP4 with NO CapCut and NO external tools. Encoding uses
// the browser/Electron WebCodecs API (hardware-accelerated H.264) muxed to MP4
// with mp4-muxer. The same drawFrame() powers the live preview.
// ─────────────────────────────────────────────────────────────────

// Resolution presets are anchored on the frame's SHORT side (height for
// landscape). Actual width/height are derived from the chosen aspect ratio.
export const RESOLUTIONS: Record<ResolutionPreset, { h: number; label: string; bitrate: number }> = {
  '480p': { h: 480, label: '480p', bitrate: 2_500_000 },
  '720p': { h: 720, label: '720p (HD)', bitrate: 5_000_000 },
  '1080p': { h: 1080, label: '1080p (Full HD)', bitrate: 12_000_000 },
  '2k': { h: 1440, label: '2K (QHD)', bitrate: 18_000_000 },
};

const ASPECT: Record<AspectRatio, [number, number]> = {
  '16:9': [16, 9], '9:16': [9, 16], '1:1': [1, 1], '4:3': [4, 3],
};

/** Rough exported file size in bytes for a resolution over `durationSec`. */
export function estimateExportBytes(resolution: ResolutionPreset, durationSec: number, mode?: 'fast' | 'balanced' | 'quality'): number {
  // the quality mode allows a 1.4× higher bitrate ceiling (see electron/ffexport.cjs)
  const videoBits = RESOLUTIONS[resolution].bitrate * (mode === 'quality' ? 1.4 : 1);
  const audioBits = 128_000;
  return Math.round(((videoBits + audioBits) * Math.max(0, durationSec)) / 8);
}

export function formatBytes(n: number): string {
  if (n >= 1_073_741_824) return (n / 1_073_741_824).toFixed(2) + ' GB';
  if (n >= 1_048_576) return (n / 1_048_576).toFixed(0) + ' MB';
  return (n / 1024).toFixed(0) + ' KB';
}

/** Frame pixel dimensions for a resolution + aspect ratio (both even). */
export function frameDims(resolution: ResolutionPreset, aspect: AspectRatio): { w: number; h: number } {
  const base = RESOLUTIONS[resolution].h;
  const [aw, ah] = ASPECT[aspect];
  // Anchor the base on the taller side so portrait keeps its detail.
  let h: number, w: number;
  if (ah >= aw) { h = base * (aspect === '9:16' ? 16 / 9 : 1); w = Math.round((h * aw) / ah); }
  else { h = base; w = Math.round((h * aw) / ah); }
  const even = (n: number) => (Math.round(n) % 2 === 0 ? Math.round(n) : Math.round(n) + 1);
  return { w: even(w), h: even(h) };
}

/** Anything the 2D canvas can draw from. */
export type DrawSource = ImageBitmap | HTMLImageElement | HTMLVideoElement | HTMLCanvasElement | OffscreenCanvas;

type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

function srcDims(src: DrawSource): { w: number; h: number } {
  // (guarded: render workers have no HTMLVideoElement)
  if (typeof HTMLVideoElement !== 'undefined' && src instanceof HTMLVideoElement) return { w: src.videoWidth || 1920, h: src.videoHeight || 1080 };
  if (typeof HTMLImageElement !== 'undefined' && src instanceof HTMLImageElement) {
    return { w: src.naturalWidth || 1920, h: src.naturalHeight || 1080 };
  }
  return { w: (src as any).width || 1920, h: (src as any).height || 1080 };
}

/**
 * Draw one composited layer: optionally a black background, then the source
 * fitted to the frame with the given transform applied about the centre.
 */
export function drawFrame(
  ctx: Ctx2D,
  src: DrawSource | null,
  transform: FrameTransform,
  W: number,
  H: number,
  fit: ImageFit = 'cover',
  clearBg = true,
): void {
  if (clearBg) {
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  if (!src) return;

  const { w: sw, h: sh } = srcDims(src);
  if (sw <= 0 || sh <= 0) return;

  let dw: number, dh: number;
  if (fit === 'fill') {
    dw = W; dh = H;
  } else {
    const f = fit === 'contain' ? Math.min(W / sw, H / sh) : Math.max(W / sw, H / sh);
    dw = sw * f; dh = sh * f;
  }

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, transform.opacity));
  ctx.translate(W / 2 + transform.translateX * W, H / 2 + transform.translateY * H);
  ctx.rotate(transform.rotate);
  ctx.scale(transform.scale, transform.scale);
  try {
    ctx.drawImage(src as CanvasImageSource, -dw / 2, -dh / 2, dw, dh);
  } catch {
    /* source not yet decodable this frame — skip */
  }
  ctx.restore();
}

/** Find the clip covering a global time (seconds). */
export function clipAt(clips: Clip[], time: number): Clip | null {
  for (const c of clips) {
    if (time >= c.start && time < c.start + c.duration) return c;
  }
  return clips.length ? clips[clips.length - 1] : null;
}

/** Stable per-clip key for looking up animation config. */
export function clipKey(clip: Clip): string {
  return clip.media.id;
}

export interface TimelineRenderCtx {
  clips: Clip[];
  animCfgs: Record<string, ClipAnimationConfig>;
  transitions: Record<string, ClipTransition>;
  /** resolve the drawable source for a media id (image bitmap or video element) */
  getSource: (mediaId: string) => DrawSource | null;
  W: number;
  H: number;
  fit: ImageFit;
  // ─── optional v2 hooks (absent = original behaviour) ───
  /** extra motion for a clip that has no user animation (auto Ken Burns) */
  motion?: (clip: Clip, idx: number, localT: number) => FrameTransform | null;
  /** global scale multiplier (keyword punch-in) */
  punch?: (time: number) => number;
  /** css filter used while drawing a clip (colour grade) */
  filterFor?: (mediaId: string, src: DrawSource | null) => string;
  /** whole-frame jitter (projector gate weave), fraction of width/height */
  shake?: (time: number) => { dx: number; dy: number };
  /** overlays drawn after the picture (tints, grain, templates, captions) */
  post?: (ctx: Ctx2D, time: number, clip: Clip | null, idx: number) => void;
}

function clipTransform(r: TimelineRenderCtx, c: Clip, idx: number, localT: number): FrameTransform {
  const cfg = r.animCfgs[c.media.id];
  let base = { ...computeTransform(cfg, localT, c.duration) };
  if (r.motion && !hasAnimation(cfg)) {
    const m = r.motion(c, idx, localT);
    if (m) base = { ...base, scale: base.scale * m.scale, translateX: base.translateX + m.translateX, translateY: base.translateY + m.translateY, rotate: base.rotate + m.rotate };
  }
  return base;
}

function drawLayer(ctx: Ctx2D, r: TimelineRenderCtx, mediaId: string, t: FrameTransform, clearBg: boolean) {
  const src = r.getSource(mediaId);
  const f = r.filterFor ? r.filterFor(mediaId, src) : 'none';
  if (f !== 'none') (ctx as any).filter = f;
  drawFrame(ctx, src, t, r.W, r.H, r.fit, clearBg);
  if (f !== 'none') (ctx as any).filter = 'none';
}

/**
 * The one function that composites a full timeline frame — animation +
 * transitions + fit. Shared by the live preview and the MP4 exporter so the
 * preview is a faithful proof of the export.
 */
export function renderTimelineFrame(ctx: Ctx2D, time: number, r: TimelineRenderCtx): void {
  const clip = clipAt(r.clips, time);
  if (!clip) {
    ctx.save(); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, r.W, r.H); ctx.restore();
    r.post?.(ctx, time, null, -1);
    return;
  }
  const idx = r.clips.indexOf(clip);
  const tcfg = r.transitions?.[clip.media.id];
  const punch = r.punch ? r.punch(time) : 1;
  const sh = r.shake ? r.shake(time) : null;

  // Inside a transition window at the start of this clip → composite prev+curr.
  if (tcfg && tcfg.transId !== TRANS_NONE_ID && tcfg.duration > 0 && idx > 0 && time < clip.start + tcfg.duration) {
    const prev = r.clips[idx - 1];
    const p = (time - clip.start) / tcfg.duration;
    // black base
    ctx.save(); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, r.W, r.H); ctx.restore();
    for (const layer of transitionLayers(tcfg.transId, p)) {
      const c = layer.which === 'prev' ? prev : clip;
      const cIdx = layer.which === 'prev' ? idx - 1 : idx;
      const localT = layer.which === 'prev'
        ? Math.min(time - prev.start, prev.duration)
        : time - clip.start;
      const base = clipTransform(r, c, cIdx, localT);
      const merged: FrameTransform = {
        scale: base.scale * layer.scale * punch,
        translateX: base.translateX + layer.dx + (sh ? sh.dx : 0),
        translateY: base.translateY + layer.dy + (sh ? sh.dy : 0),
        rotate: base.rotate + (layer.rotate || 0),
        opacity: base.opacity * layer.alpha,
      };
      if (layer.mask) {
        if (layer.mask.p <= 0) continue;
        ctx.save(); maskPath(ctx as any, layer.mask.shape, layer.mask.p, r.W, r.H); ctx.clip();
        drawLayer(ctx, r, c.media.id, merged, false);
        ctx.restore();
      } else drawLayer(ctx, r, c.media.id, merged, false);
    }
    const flash = transitionFlash(tcfg.transId, p);
    if (flash && flash.alpha > 0) {
      ctx.save(); ctx.globalAlpha = Math.min(1, flash.alpha); ctx.fillStyle = flash.color;
      if (tcfg.transId === 'film-burn') ctx.globalCompositeOperation = 'screen';
      else if (flash.blend) ctx.globalCompositeOperation = flash.blend;
      ctx.fillRect(0, 0, r.W, r.H); ctx.restore();
    }
    r.post?.(ctx, time, clip, idx);
    return;
  }

  // Normal single-clip frame.
  const transform = clipTransform(r, clip, idx, time - clip.start);
  if (punch !== 1) transform.scale *= punch;
  if (sh) { transform.translateX += sh.dx; transform.translateY += sh.dy; transform.scale *= 1.012; }
  drawLayer(ctx, r, clip.media.id, transform, true);
  r.post?.(ctx, time, clip, idx);
}

// ─── MP4 export ──────────────────────────────────────────────────

export interface CancelSignal { cancelled: boolean }

export interface VideoExportInput {
  clips: Clip[];
  audioDuration: number;
  clipAnimations: Record<string, ClipAnimationConfig>;
  transitions?: Record<string, ClipTransition>;
  /** decoded images keyed by media id */
  imageBitmaps: Map<string, DrawSource>;
  /** optional seekable <video> elements keyed by media id */
  videoElements?: Map<string, HTMLVideoElement>;
  /** concatenated audio (all parts) — may be null for silent export */
  audioBuffer: AudioBuffer | null;
  settings: VideoExportSettings;
  onProgress?: (fraction: number, message: string) => void;
  signal?: CancelSignal;
  /**
   * When provided, the MP4 is streamed to disk chunk-by-chunk through this
   * sink instead of being buffered in memory — no giant Blob/ArrayBuffer, so
   * long videos don't exhaust RAM. Returns null (the file is already written).
   */
  nativeSink?: { write: (chunk: Uint8Array, position: number) => Promise<unknown> };
  // ─── optional v2 ───
  /** build the full render ctx (hooks: grade, captions, templates…) for the frame size */
  renderCtxFactory?: (getSource: (id: string) => DrawSource | null, W: number, H: number) => TimelineRenderCtx;
  /** silence-removal remap: output time → source time */
  remap?: { outDuration: number; outToSrc: (t: number) => number; identity: boolean };
  /** audio mixer (music, ducking, sfx, cuts); replaces the plain voice path */
  mixerFactory?: (sampleRate: number, channels: number) => { totalSamples: number; render: (o0: number, n: number) => Float32Array };
  /** called before a frame is drawn on this thread (load images it needs); may return a promise */
  beforeFrame?: (time: number) => Promise<void> | undefined;
  /** frames drawn elsewhere (parallel render workers), delivered in order; null = draw here */
  frameSourceFactory?: (totalFrames: number, W: number, H: number, fps: number) => Promise<{ next: (i: number) => Promise<any | null> } | null>;
  /** export speed report */
  onStats?: (s: { frames: number; seconds: number; fps: number; encoder: string; parallel: boolean; note: string; outFrames: number }) => void;
  /** encoder choice: auto (measured), hardware, software */
  encoderPref?: EncoderPref;
  /** why software was forced (shown in the speed report) */
  encoderReason?: string;
}

export function webCodecsAvailable(): boolean {
  return typeof (globalThis as any).VideoEncoder === 'function'
    && typeof (globalThis as any).VideoFrame === 'function';
}

export type EncoderPref = 'auto' | 'hardware' | 'software';

const AVC_CANDIDATES = ['avc1.640034', 'avc1.640033', 'avc1.640032', 'avc1.64002a', 'avc1.640028', 'avc1.4d0028', 'avc1.42001f'];

async function supportedCodec(width: number, height: number, fps: number, bitrate: number, hw: boolean): Promise<string | null> {
  const VE: any = (globalThis as any).VideoEncoder;
  for (const codec of AVC_CANDIDATES) {
    try {
      const support = await VE.isConfigSupported({ codec, width, height, bitrate, framerate: fps, bitrateMode: 'variable', ...(hw ? { hardwareAcceleration: 'prefer-hardware' } : {}) });
      if (support?.supported) return codec;
    } catch { /* try next */ }
  }
  return null;
}

/** Photo-like test frames with film-grain noise — hard enough to reveal an encoder that drops frames. */
let testFrames: ImageBitmap[] | null = null;
async function makeTestFrames(width: number, height: number, n: number): Promise<ImageBitmap[]> {
  if (testFrames && testFrames.length >= n && testFrames[0].width === width && testFrames[0].height === height) return testFrames;
  testFrames?.forEach((b) => b.close());
  const cv = new OffscreenCanvas(width, height);
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  const noise = g.createImageData(256, 256);
  for (let i = 0; i < noise.data.length; i += 4) { const v = Math.random() * 255; noise.data[i] = noise.data[i + 1] = noise.data[i + 2] = v; noise.data[i + 3] = 70; }
  const tile = new OffscreenCanvas(256, 256); tile.getContext('2d')!.putImageData(noise, 0, 0);
  const out: ImageBitmap[] = [];
  for (let f = 0; f < Math.min(n, 12); f++) {
    for (let k = 0; k < 160; k++) { g.fillStyle = `hsl(${(k * 37 + f * 11) % 360},55%,${25 + (k % 50)}%)`; g.fillRect(((k * 151 + f * 9) % width), ((k * 89 + f * 5) % height), width / 7, height / 6); }
    for (let y = -(f * 13) % 256; y < height; y += 256) for (let x = -(f * 29) % 256; x < width; x += 256) g.drawImage(tile, x, y);
    out.push(await createImageBitmap(cv));
  }
  testFrames = out;
  return out;
}

/**
 * Encode `n` test frames as fast as they can be fed. Returns frames/second,
 * or 0 when the encoder failed or returned fewer frames than it was given
 * (= it drops frames, which makes the video stutter).
 */
async function timeEncoder(codec: string, hw: boolean, width: number, height: number, fps: number, bitrate: number, n: number): Promise<number> {
  const VE: any = (globalThis as any).VideoEncoder;
  const VF: any = (globalThis as any).VideoFrame;
  if (typeof OffscreenCanvas === 'undefined') return 1;
  let outs = 0, failed = false;
  try {
    const frames = await makeTestFrames(width, height, n);
    const enc = new VE({ output: () => { outs++; }, error: () => { failed = true; } });
    enc.configure({ codec, width, height, bitrate, framerate: fps, latencyMode: 'quality', bitrateMode: 'variable', ...(hw ? { hardwareAcceleration: 'prefer-hardware' } : {}) });
    const t0 = performance.now();
    for (let i = 0; i < n && !failed; i++) {
      const f = new VF(frames[i % frames.length], { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) });
      enc.encode(f, { keyFrame: i % (fps * 2) === 0 }); f.close();
      while (enc.encodeQueueSize > 8) await new Promise((r) => setTimeout(r));
    }
    await Promise.race([enc.flush(), new Promise((r) => setTimeout(r, 8000))]);
    const secs = (performance.now() - t0) / 1000;
    try { enc.close(); } catch { /* closed */ }
    if (failed || outs < n) return 0;
    return n / Math.max(0.001, secs);
  } catch { return 0; }
}

/**
 * Pick the H.264 encoder. The graphics chip's encoder (Intel Quick Sync /
 * AMD / NVIDIA) is used only when it proves it returns EVERY frame (some
 * drivers silently drop frames on detailed scenes → stuttering video) and —
 * for longer exports — is not slower than the software encoder on this PC.
 */
async function pickAvcCodec(width: number, height: number, fps: number, bitrate: number, pref: EncoderPref, longJob: boolean, softwareReason?: string): Promise<{ codec: string; hw: boolean; note: string }> {
  const sw = await supportedCodec(width, height, fps, bitrate, false);
  if (pref !== 'software') {
    const hwCodec = await supportedCodec(width, height, fps, bitrate, true);
    if (hwCodec) {
      const hwFps = await timeEncoder(hwCodec, true, width, height, fps, bitrate, 60);
      if (hwFps > 0) {
        if (pref === 'hardware' || !sw || !longJob) return { codec: hwCodec, hw: true, note: `hardware ${hwFps.toFixed(0)} fps in test` };
        const swFps = await timeEncoder(sw, false, width, height, fps, bitrate, 45);
        // the hardware encoder also leaves the CPU free for drawing, so it wins close calls
        if (hwFps >= swFps * 0.8) return { codec: hwCodec, hw: true, note: `hardware ${hwFps.toFixed(0)} fps vs software ${swFps.toFixed(0)} fps in test` };
        return { codec: sw, hw: false, note: `software ${swFps.toFixed(0)} fps beat hardware ${hwFps.toFixed(0)} fps in test` };
      }
      if (sw) return { codec: sw, hw: false, note: 'hardware encoder dropped test frames — using software' };
    }
  }
  return { codec: sw || 'avc1.42001f', hw: false, note: pref === 'software' ? (softwareReason || 'chosen in settings') : 'no hardware encoder on this PC' };
}

export function seekVideo(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve) => {
    const done = () => { video.removeEventListener('seeked', done); resolve(); };
    if (Math.abs(video.currentTime - time) < 0.001) { resolve(); return; }
    video.addEventListener('seeked', done, { once: true });
    try { video.currentTime = time; } catch { resolve(); }
    // Safety timeout so a stuck seek can't hang the whole export.
    setTimeout(() => resolve(), 400);
  });
}

/**
 * Render the timeline to an MP4 Blob. Video is drawn frame-by-frame with the
 * assigned animations; audio (all parts, already concatenated) is AAC-encoded
 * and muxed in.
 */
export async function exportVideo(input: VideoExportInput): Promise<Blob | null> {
  if (!webCodecsAvailable()) {
    throw new Error('In-app video encoding needs WebCodecs (Chromium / the desktop app). Please export from the AutoCapcut desktop app.');
  }

  const { clips, audioDuration, clipAnimations, imageBitmaps, videoElements, audioBuffer, settings } = input;
  const transitions = input.transitions || {};
  const fit: ImageFit = settings.imageFit || 'cover';
  const res = RESOLUTIONS[settings.resolution];
  const { w: W, h: H } = frameDims(settings.resolution, settings.aspectRatio || '16:9');
  const fps = settings.fps;
  const srcTotal = Math.max(audioDuration, clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0));
  const remap = input.remap && !input.remap.identity ? input.remap : null;
  const total = remap ? remap.outDuration : srcTotal;
  if (total <= 0) throw new Error('Nothing to export — the timeline is empty.');
  const totalFrames = Math.max(1, Math.ceil(total * fps));

  const report = (f: number, m: string) => input.onProgress?.(Math.max(0, Math.min(1, f)), m);
  const checkCancel = () => { if (input.signal?.cancelled) throw new Error('Export cancelled'); };

  // Canvas
  const canvas: any = typeof OffscreenCanvas !== 'undefined'
    ? new OffscreenCanvas(W, H)
    : Object.assign(document.createElement('canvas'), { width: W, height: H });
  // alpha:false lets the compositor skip per-pixel blending work — faster.
  const ctx = canvas.getContext('2d', { alpha: false }) as Ctx2D;
  // photos are pre-resampled once with the best filter; per frame, bilinear +
  // mipmaps ('medium') is just as sharp at these ratios and twice as fast
  (ctx as any).imageSmoothingEnabled = true;
  (ctx as any).imageSmoothingQuality = 'medium';
  if (!ctx) throw new Error('Could not create a 2D canvas context for rendering.');

  // Audio config
  let sampleRate = audioBuffer && audioBuffer.length > 0 ? audioBuffer.sampleRate : 48000;
  const channels = audioBuffer && audioBuffer.length > 0 ? Math.min(audioBuffer.numberOfChannels, 2) : 2;
  // Pick an audio codec the encoder really supports: AAC at the source rate,
  // else AAC at 48/44.1 kHz, else Opus at 48 kHz. With the v2 mixer any of
  // these works because it resamples chunk-by-chunk.
  let audioCodec: { mux: 'aac' | 'opus'; enc: string } = { mux: 'aac', enc: 'mp4a.40.2' };
  if (input.mixerFactory) {
    const AE: any = (globalThis as any).AudioEncoder;
    const ok = async (codec: string, sr: number) => {
      try { return !!(await AE?.isConfigSupported({ codec, sampleRate: sr, numberOfChannels: channels, bitrate: 128_000 }))?.supported; } catch { return false; }
    };
    const pick = (await ok('mp4a.40.2', sampleRate)) ? { c: audioCodec, sr: sampleRate }
      : (await ok('mp4a.40.2', 48000)) ? { c: audioCodec, sr: 48000 }
      : (await ok('mp4a.40.2', 44100)) ? { c: audioCodec, sr: 44100 }
      : (await ok('opus', 48000)) ? { c: { mux: 'opus' as const, enc: 'opus' }, sr: 48000 }
      : { c: audioCodec, sr: sampleRate };
    audioCodec = pick.c; sampleRate = pick.sr;
  }
  const mixer = input.mixerFactory ? input.mixerFactory(sampleRate, channels) : null;
  const hasAudio = (!!audioBuffer && audioBuffer.length > 0) || (!!mixer && mixer.totalSamples > 0);

  // Muxer — stream straight to disk when a native sink is given (memory-safe
  // for long videos), otherwise buffer in memory and return a Blob.
  const streaming = !!input.nativeSink;
  const pendingWrites: Promise<unknown>[] = [];
  const target: any = streaming
    ? new StreamTarget({
        onData: (data: Uint8Array, position: number) => {
          const copy = data.slice(); // data is a reused view — own it before async write
          scrubBytes(copy);
          pendingWrites.push(input.nativeSink!.write(copy, position));
        },
        chunked: true,
      })
    : new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: 'avc', width: W, height: H, frameRate: fps },
    ...(hasAudio ? { audio: { codec: audioCodec.mux, numberOfChannels: channels, sampleRate } } : {}),
    fastStart: streaming ? false : 'in-memory',
  } as any);

  // Encoders
  const VideoEncoderCtor: any = (globalThis as any).VideoEncoder;
  const VideoFrameCtor: any = (globalThis as any).VideoFrame;
  // 60 fps needs ~1.5× the bits of 30 fps for the same per-frame quality
  const bitrate = Math.round(res.bitrate * (fps > 30 ? 1.5 : 1));
  report(0.14, 'Choosing the fastest encoder that keeps every frame…');
  const picked = await pickAvcCodec(W, H, fps, bitrate, input.encoderPref || 'auto', totalFrames > 900, input.encoderReason);
  const codec = picked.codec;

  let encoderError: any = null;
  let outFrames = 0;
  const videoEncoder = new VideoEncoderCtor({
    output: (chunk: any, meta: any) => { outFrames++; muxer.addVideoChunk(chunk, meta); },
    error: (e: any) => { encoderError = e; },
  });
  let hwUsed = picked.hw;
  // variable bitrate: detailed scenes get more bits instead of dropped frames
  const vcfg = { codec, width: W, height: H, bitrate, framerate: fps, latencyMode: 'quality', bitrateMode: 'variable' };
  try {
    videoEncoder.configure({ ...vcfg, ...(picked.hw ? { hardwareAcceleration: 'prefer-hardware' } : {}) });
  } catch {
    hwUsed = false;
    videoEncoder.configure(vcfg);
  }

  const frameSource = input.frameSourceFactory ? await input.frameSourceFactory(totalFrames, W, H, fps) : null;

  // Source provider for the unified renderer.
  const getSource = (mediaId: string): DrawSource | null =>
    imageBitmaps.get(mediaId) || videoElements?.get(mediaId) || null;
  const renderCtx: TimelineRenderCtx = input.renderCtxFactory
    ? input.renderCtxFactory(getSource, W, H)
    : { clips, animCfgs: clipAnimations, transitions, getSource, W, H, fit };

  // ── Video frames ──
  const frameDurUs = 1_000_000 / fps;
  let lastYield = performance.now();
  const stats = { render: 0, encode: 0, drain: 0, seek: 0, yield: 0, t0: performance.now() };
  for (let i = 0; i < totalFrames; i++) {
    if (encoderError) throw new Error(`Video encoder error: ${encoderError.message || encoderError}`);

    let frame: any;
    const r0 = performance.now();
    if (frameSource) frame = await frameSource.next(i); // null → a video is on screen: draw it here
    if (!frame) {
      const time = remap ? remap.outToSrc(i / fps) : i / fps;
      // Seek the current clip's video (if any) so it shows the right frame.
      const cur = clipAt(clips, time);
      if (cur && !cur.isImage) {
        const v = videoElements?.get(cur.media.id);
        if (v) {
          const seekTarget = cur.sourceTrimStart + (time - cur.start);
          if (Math.abs(v.currentTime - seekTarget) > 0.06) { const s0 = performance.now(); await seekVideo(v, seekTarget); stats.seek += performance.now() - s0; }
        }
      }
      const pf = input.beforeFrame?.(time);
      if (pf) await pf;
      renderTimelineFrame(ctx, time, renderCtx);
      frame = new VideoFrameCtor(canvas, { timestamp: Math.round(i * frameDurUs), duration: Math.round(frameDurUs) });
    }
    const r1 = performance.now();
    stats.render += r1 - r0;

    // Keyframe every 2s for good seeking without bloating size.
    videoEncoder.encode(frame, { keyFrame: i % (fps * 2) === 0 });
    frame.close();
    // Frame-drop watchdog: every frame given to the encoder must come out.
    if (i % 120 === 119 && hwUsed && i + 1 - outFrames - videoEncoder.encodeQueueSize > 40) {
      throw new Error(`ENCODER_DROPPED_FRAMES: ${i + 1 - outFrames - videoEncoder.encodeQueueSize} frames lost by the hardware encoder`);
    }
    stats.encode += performance.now() - r1;

    // Backpressure: let the encoder drain if its queue grows too deep.
    if (videoEncoder.encodeQueueSize > 16) {
      const d0 = performance.now();
      while (videoEncoder.encodeQueueSize > 8) {
        await new Promise((r) => setTimeout(r));
        checkCancel();
      }
      stats.drain += performance.now() - d0;
    }
    // Yield roughly every 120ms of wall-clock so the UI/progress stay live
    // without the per-frame await overhead that made exports crawl.
    const now = performance.now();
    if (now - lastYield > 120) {
      const el = (now - stats.t0) / 1000, rate = (i + 1) / Math.max(0.001, el);
      const left = Math.max(0, Math.round((totalFrames - i - 1) / rate));
      report((i / totalFrames) * 0.8, `Rendering video — frame ${i + 1}/${totalFrames} · ${rate.toFixed(0)} fps · ~${left >= 60 ? `${Math.floor(left / 60)} min ${left % 60}s` : `${left}s`} left`);
      await new Promise((r) => setTimeout(r));
      checkCancel();
      // Flush queued disk writes so streamed chunks don't pile up in memory
      // (and so a disk-full error surfaces promptly).
      if (streaming && pendingWrites.length > 24) await Promise.all(pendingWrites.splice(0));
      lastYield = performance.now();
    }
  }
  { const f0 = performance.now(); await videoEncoder.flush(); stats.drain += performance.now() - f0; }
  if (outFrames < totalFrames) {
    if (hwUsed) throw new Error(`ENCODER_DROPPED_FRAMES: ${totalFrames - outFrames} of ${totalFrames} frames lost by the hardware encoder`);
    console.warn(`[export] encoder returned ${outFrames}/${totalFrames} frames`);
  }
  const secs = (performance.now() - stats.t0) / 1000;
  console.info('[export-stats]', JSON.stringify({ frames: totalFrames, W, H, codec, hw: hwUsed, parallel: !!frameSource, ms: Math.round(secs * 1000), render: Math.round(stats.render), encodeCall: Math.round(stats.encode), drain: Math.round(stats.drain), seek: Math.round(stats.seek) }));
  input.onStats?.({ frames: totalFrames, seconds: secs, fps: totalFrames / Math.max(0.001, secs), encoder: hwUsed ? 'hardware' : 'software', parallel: !!frameSource, note: picked.note, outFrames });
  if (streaming) await Promise.all(pendingWrites.splice(0));
  report(0.85, 'Video track done');

  // ── Audio ──
  if (hasAudio) {
    checkCancel();
    const AudioEncoderCtor: any = (globalThis as any).AudioEncoder;
    const AudioDataCtor: any = (globalThis as any).AudioData;
    if (AudioEncoderCtor && AudioDataCtor) {
      let audioErr: any = null;
      const audioEncoder = new AudioEncoderCtor({
        output: (chunk: any, meta: any) => muxer.addAudioChunk(chunk, meta),
        error: (e: any) => { audioErr = e; },
      });
      audioEncoder.configure({ codec: audioCodec.enc, sampleRate, numberOfChannels: channels, bitrate: 128_000 });

      const totalSamples = mixer ? mixer.totalSamples : audioBuffer!.length;
      const chunkFrames = 4096;
      const chData: Float32Array[] = [];
      if (!mixer) for (let c = 0; c < channels; c++) chData.push(audioBuffer!.getChannelData(c));

      for (let offset = 0; offset < totalSamples; offset += chunkFrames) {
        checkCancel();
        if (audioErr) throw new Error(`Audio encoder error: ${audioErr.message || audioErr}`);
        const n = Math.min(chunkFrames, totalSamples - offset);
        // planar f32: [ch0 samples..., ch1 samples...]
        const vol = settings.audioVolume ?? 1;
        const planar = mixer ? mixer.render(offset, n) : new Float32Array(n * channels);
        if (!mixer) for (let c = 0; c < channels; c++) {
          const srcCh = chData[c].subarray(offset, offset + n);
          if (vol === 1) {
            planar.set(srcCh, c * n);
          } else {
            const base = c * n;
            for (let i = 0; i < n; i++) {
              let s = srcCh[i] * vol;
              if (s > 1) s = 1; else if (s < -1) s = -1; // clamp so louder never distorts
              planar[base + i] = s;
            }
          }
        }
        const audioData = new AudioDataCtor({
          format: 'f32-planar',
          sampleRate,
          numberOfFrames: n,
          numberOfChannels: channels,
          timestamp: Math.round((offset / sampleRate) * 1_000_000),
          data: planar,
        });
        audioEncoder.encode(audioData);
        audioData.close();
        if ((offset / chunkFrames) % 20 === 0) {
          report(0.85 + (offset / totalSamples) * 0.1, 'Encoding audio…');
          await new Promise((r) => setTimeout(r, 0));
        }
      }
      await audioEncoder.flush();
    }
  }

  report(0.97, 'Finalizing MP4…');
  muxer.finalize();
  if (streaming) {
    await Promise.all(pendingWrites.splice(0));
    report(1, 'Done');
    return null; // already written to disk
  }
  const buffer: ArrayBuffer = (target as any).buffer;
  scrubBytes(new Uint8Array(buffer));
  report(1, 'Done');
  return new Blob([buffer], { type: 'video/mp4' });
}

// The muxer writes its own name ("mp4-muxer-hdlr") into each track's handler
// box — a tool fingerprint. Overwrite it in-place with a neutral, generic ISO
// handler name (same byte length, so box sizes stay valid). We do not fake any
// other editor's identity; we only remove the machine tag. Works on any byte
// range, so it also cleans individual streamed chunks.
function scrubBytes(bytes: Uint8Array): void {
  const needle = 'mp4-muxer-hdlr';
  const replacement = 'ISO Media file'; // exactly 14 chars, same as the needle
  const find = [...needle].map((c) => c.charCodeAt(0));
  for (let i = 0; i <= bytes.length - find.length; i++) {
    let match = true;
    for (let j = 0; j < find.length; j++) {
      if (bytes[i + j] !== find[j]) { match = false; break; }
    }
    if (match) {
      for (let j = 0; j < replacement.length; j++) bytes[i + j] = replacement.charCodeAt(j);
      i += find.length - 1;
    }
  }
}
