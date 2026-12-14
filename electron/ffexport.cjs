// FFmpeg export engine (main process).
//
// The renderer draws frames (in parallel workers) and sends them here as raw
// YUV 4:2:0; FFmpeg encodes them — with the PC's video engine when it has
// one (Intel Quick Sync, NVIDIA NVENC, AMD AMF), else x264 on all CPU cores —
// together with the pre-mixed audio into one MP4. FFmpeg encodes every frame
// it is given (constant frame rate, nothing dropped).
const { ipcMain, shell } = require('electron');
const { spawn, execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

/** Encoder candidates, fastest first. Each gets its own quality settings. */
const ENCODERS = {
  h264_qsv: { label: 'Intel Quick Sync (graphics chip)', hw: true },
  h264_nvenc: { label: 'NVIDIA NVENC (graphics card)', hw: true },
  h264_amf: { label: 'AMD AMF (graphics chip)', hw: true },
  h264_videotoolbox: { label: 'Apple VideoToolbox (Mac video engine)', hw: true },
  libx264: { label: 'x264 (all CPU cores)', hw: false },
};

/**
 * variant 0 = tuned settings; variant 1 = bare minimum (for older drivers /
 * FFmpeg builds that reject one of the tuning options) — so a working
 * graphics chip is never skipped over an unknown flag.
 */
/**
 * Export modes (same resolution, frame rate and every frame in all of them):
 *  fast     — the encoder's quickest settings (x264: 2.7× less CPU than
 *             balanced, measured −0.7 dB PSNR at the same bitrate cap)
 *  balanced — default
 *  quality  — slower settings, CRF 18 and a 1.4× higher bitrate ceiling
 *             (x264: measured +1.4 dB PSNR, 1.8× the encoder CPU)
 */
const MODES = {
  fast: { x264: 'ultrafast', crf: 20, qsv: 'veryfast', nvenc: 'p2', cq: 21, amf: 'speed', rate: 1 },
  balanced: { x264: 'superfast', crf: 20, qsv: 'medium', nvenc: 'p4', cq: 20, amf: 'balanced', rate: 1 },
  quality: { x264: 'veryfast', crf: 18, qsv: 'slow', nvenc: 'p6', cq: 18, amf: 'quality', rate: 1.4 },
};

function encoderArgs(enc, bitrate, fps, variant = 0, mode = 'balanced') {
  const M = MODES[mode] || MODES.balanced;
  const b = Math.round((bitrate * M.rate) / 1000);
  if (variant === 1 && ENCODERS[enc] && ENCODERS[enc].hw) {
    return ['-c:v', enc, '-b:v', `${b}k`, '-g', String(Math.round(fps * 2)), '-pix_fmt', enc === 'h264_nvenc' || enc === 'h264_videotoolbox' ? 'yuv420p' : 'nv12'];
  }
  const max = `${Math.round(b * 1.3)}k`, buf = `${b * 2}k`;
  const gop = String(Math.round(fps * 2));
  switch (enc) {
    case 'h264_qsv': return ['-c:v', 'h264_qsv', '-preset', M.qsv, '-b:v', `${b}k`, '-maxrate', max, '-bufsize', buf, '-look_ahead', '0', '-profile:v', 'high', '-g', gop, '-pix_fmt', 'nv12'];
    case 'h264_nvenc': return ['-c:v', 'h264_nvenc', '-preset', M.nvenc, '-rc', 'vbr', '-cq', String(M.cq), '-b:v', `${b}k`, '-maxrate', max, '-bufsize', buf, '-profile:v', 'high', '-g', gop, '-pix_fmt', 'yuv420p'];
    case 'h264_amf': return ['-c:v', 'h264_amf', '-quality', M.amf, '-rc', 'vbr_peak', '-b:v', `${b}k`, '-maxrate', max, '-profile:v', 'high', '-g', gop, '-pix_fmt', 'nv12'];
    case 'h264_videotoolbox': return ['-c:v', 'h264_videotoolbox', ...(mode === 'fast' ? ['-realtime', '1'] : []), '-b:v', `${b}k`, '-maxrate', max, '-bufsize', buf, '-profile:v', 'high', '-g', gop, '-pix_fmt', 'yuv420p'];
    default: return ['-c:v', 'libx264', '-preset', process.env.AUTOCAPCUT_X264_PRESET || M.x264, '-crf', String(M.crf), '-maxrate', max, '-bufsize', buf, '-profile:v', 'high', '-g', gop, '-pix_fmt', 'yuv420p', '-threads', '0'];
  }
}

const COLOR = ['-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709'];

/**
 * FFmpeg writes "Lavc <encoder>" into the MP4's 32-byte compressor-name field;
 * blank it in place (fixed size, so the file stays valid) — no tool names.
 */
function scrubCompressorName(file) {
  let fd = null;
  try {
    fd = fs.openSync(file, 'r+');
    const head = Buffer.alloc(Math.min(4 * 1024 * 1024, fs.fstatSync(fd).size));
    fs.readSync(fd, head, 0, head.length, 0);
    let at = 0;
    for (;;) {
      const i = head.indexOf('Lavc', at);
      if (i < 1) break;
      const len = head[i - 1];
      if (len > 0 && len < 32) { const blank = Buffer.alloc(32); fs.writeSync(fd, blank, 0, 32, i - 1); }
      at = i + 4;
    }
  } catch { /* leave the file as it is */ } finally { if (fd !== null) try { fs.closeSync(fd); } catch { /* ignore */ } }
}

function run(bin, args, timeoutMs) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    execFile(bin, args, { windowsHide: true, timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024 }, (err, _o, stderr) => {
      resolve({ ok: !err, ms: Date.now() - t0, err: err ? String(stderr || err.message).trim().split(/\r?\n/).slice(-2).join(' | ').slice(0, 240) : '' });
    });
  });
}

function register({ ffmpegPath, exportDirOf, log }) {
  const probeCache = new Map();
  const variantOf = new Map(); // encoder → settings variant that worked
  let job = null; // { proc, outPath, audioPath, stderr: string[], done: Promise }

  /**
   * Which encoders work on this PC at this size: each candidate encodes 60
   * test frames; must succeed (exit 0). Results cached per size/fps.
   */
  async function probe(W, H, fps) {
    const key = `${W}x${H}@${fps}`;
    if (probeCache.has(key)) return probeCache.get(key);
    const bin = ffmpegPath();
    const out = [];
    for (const enc of Object.keys(ENCODERS)) {
      const tryArgs = (v) => ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', `testsrc2=size=${W}x${H}:rate=${fps}`, '-frames:v', '60', ...encoderArgs(enc, 8_000_000, fps, v), '-f', 'null', '-'];
      let r = await run(bin, tryArgs(0), 25000);
      variantOf.set(enc, 0);
      if (!r.ok && ENCODERS[enc].hw && !/Unknown encoder/i.test(r.err)) {
        const r1 = await run(bin, tryArgs(1), 25000);
        if (r1.ok) { r = r1; variantOf.set(enc, 1); }
      }
      out.push({ encoder: enc, label: ENCODERS[enc].label, hw: ENCODERS[enc].hw, ok: r.ok, fps: r.ok ? Math.round(60000 / Math.max(1, r.ms)) : 0, error: r.err });
    }
    probeCache.set(key, out);
    return out;
  }

  ipcMain.handle('ffx-available', () => { try { return fs.existsSync(ffmpegPath()); } catch { return false; } });

  ipcMain.handle('ffx-probe', async (_e, { W, H, fps }) => probe(W, H, fps));

  // Audio is mixed first (fast) into a temporary raw PCM file.
  ipcMain.handle('ffx-audio-open', () => {
    const p = path.join(os.tmpdir(), `ac-audio-${Date.now()}-${Math.random().toString(36).slice(2)}.pcm`);
    fs.writeFileSync(p, Buffer.alloc(0));
    return p;
  });
  ipcMain.handle('ffx-audio-write', (_e, { file, chunk }) => { fs.appendFileSync(file, Buffer.from(chunk)); return true; });

  ipcMain.handle('ffx-start', async (_e, { filename, W, H, fps, encoder, bitrate, audio, mode }) => {
    if (job) { try { job.proc.kill('SIGKILL'); } catch { /* gone */ } job = null; }
    const dir = exportDirOf();
    fs.mkdirSync(dir, { recursive: true });
    const outPath = path.join(dir, filename);
    const args = ['-y', '-hide_banner', '-loglevel', 'error', '-nostats',
      '-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-s', `${W}x${H}`, '-r', String(fps), ...COLOR, '-i', 'pipe:0'];
    if (audio) args.push('-f', 's16le', '-ar', String(audio.sampleRate), '-ac', String(audio.channels), '-i', audio.file);
    args.push('-map', '0:v:0');
    if (audio) args.push('-map', '1:a:0', '-c:a', 'aac', '-b:a', '192k');
    args.push(...encoderArgs(encoder, bitrate, fps, variantOf.get(encoder) || 0, mode), ...COLOR, '-r', String(fps),
      // no tool names in the file: no encoder tags, no x264 settings note
      '-bsf:v', 'filter_units=remove_types=6', '-fflags', '+bitexact', '-map_metadata', '-1',
      '-metadata:s:v:0', 'handler_name=VideoHandler', ...(audio ? ['-metadata:s:a:0', 'handler_name=SoundHandler'] : []),
      '-movflags', '+faststart', ...(audio ? ['-shortest'] : []), outPath);
    const proc = spawn(ffmpegPath(), args, { windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] });
    const stderr = [];
    proc.stderr.on('data', (d) => { stderr.push(String(d)); if (stderr.length > 40) stderr.shift(); });
    const done = new Promise((resolve) => proc.on('close', (code) => resolve(code)));
    proc.stdin.on('error', () => { /* reported via exit code */ });
    job = { proc, outPath, audioPath: audio ? audio.file : null, stderr, done, exited: false };
    done.then(() => { if (job && job.proc === proc) job.exited = true; });
    log && log(`ffmpeg export started: ${encoder} (${mode || 'balanced'}) ${W}x${H}@${fps} → ${outPath}`);
    return outPath;
  });

  /** One frame (raw YUV 4:2:0). Resolves once FFmpeg has taken it (back-pressure). */
  ipcMain.handle('ffx-frame', (_e, data) => new Promise((resolve, reject) => {
    if (!job || job.exited) { reject(new Error(job ? `ffmpeg stopped: ${job.stderr.join('').trim().slice(-300)}` : 'no export running')); return; }
    const buf = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
    const ok = job.proc.stdin.write(buf, (err) => { if (err) reject(err); });
    if (ok) resolve(true); else job.proc.stdin.once('drain', () => resolve(true));
  }));

  ipcMain.handle('ffx-finish', async () => {
    if (!job) return { ok: false, error: 'no export running' };
    const j = job;
    try { j.proc.stdin.end(); } catch { /* closed */ }
    const code = await j.done;
    job = null;
    if (j.audioPath) { try { fs.unlinkSync(j.audioPath); } catch { /* ignore */ } }
    if (code !== 0) {
      try { fs.unlinkSync(j.outPath); } catch { /* ignore */ }
      return { ok: false, error: `ffmpeg exit ${code}: ${j.stderr.join('').trim().slice(-400)}` };
    }
    scrubCompressorName(j.outPath);
    try { shell.showItemInFolder(j.outPath); } catch { /* headless */ }
    return { ok: true, path: j.outPath };
  });

  ipcMain.handle('ffx-abort', async (_e, opts) => {
    const j = job; job = null;
    if (j) {
      try { j.proc.kill('SIGKILL'); } catch { /* gone */ }
      await Promise.race([j.done, new Promise((r) => setTimeout(r, 3000))]);
      try { fs.unlinkSync(j.outPath); } catch { /* ignore */ }
      if (j.audioPath) { try { fs.unlinkSync(j.audioPath); } catch { /* ignore */ } }
    }
    if (opts && opts.audioFile) { try { fs.unlinkSync(opts.audioFile); } catch { /* ignore */ } }
    return true;
  });
}

module.exports = { register, ENCODERS, encoderArgs, MODES };
