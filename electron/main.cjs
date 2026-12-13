const { app, BrowserWindow, session, shell, Menu, protocol, net, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFile } = require('child_process');
const { pathToFileURL } = require('url');

// ─── Native offline transcription (whisper.cpp) ───────────────────────────
// A self-contained whisper.cpp binary + ggml model are bundled as extra
// resources. This runs Whisper natively (all CPU cores) — far faster and more
// reliable than the in-browser WASM engine, fully offline and free.
function nativeDir() {
  if (process.env.AUTOCAPCUT_NATIVE_DIR) return process.env.AUTOCAPCUT_NATIVE_DIR;
  return app.isPackaged
    ? path.join(process.resourcesPath, 'native')
    : path.join(__dirname, '..', 'native');
}
function nativeBinPath() {
  return path.join(nativeDir(), process.platform === 'win32' ? 'whisper-cli.exe' : 'whisper-cli');
}
function nativeCompatBinPath() {
  return path.join(nativeDir(), process.platform === 'win32' ? 'whisper-cli-compat.exe' : 'whisper-cli-compat');
}
// Built exactly like v1.7.3 (the build proven to work on users' PCs).
function nativeProvenBinPath() {
  return path.join(nativeDir(), process.platform === 'win32' ? 'whisper-cli-proven.exe' : 'whisper-cli-proven');
}
/** Engine builds in the order to try: the one that worked last time first. */
function whisperOrder() {
  const all = [['fast', nativeBinPath()], ['proven', nativeProvenBinPath()], ['compat', nativeCompatBinPath()]]
    .filter(([, p]) => { try { return fs.existsSync(p); } catch { return false; } });
  const pref = loadWhisperVariant();
  const i = all.findIndex(([v]) => v === pref);
  if (i > 0) all.unshift(all.splice(i, 1)[0]);
  return all;
}
/** Turn a process failure into words a user (and support) can act on. */
function explainWhisperError(err, stderr) {
  if (!err) return 'unknown error';
  if (err.killed || err.signal === 'SIGTERM') return 'timed out (no result after 4 minutes)';
  if (err.signal === 'SIGILL') return 'this CPU does not support the engine build (illegal instruction)';
  if (err.signal && err.signal !== 'SIGTERM') return `the engine crashed (${err.signal})`;
  if (err.code === 'ENOENT') return 'engine file missing — your antivirus may have removed it';
  if (err.code === 'EACCES' || err.code === 'EPERM') return 'blocked from running — allow AutoCapcut in your antivirus';
  const code = typeof err.code === 'number' ? (err.code >>> 0) : null;
  const known = {
    0xC000001D: 'this CPU does not support the engine build (illegal instruction)',
    0xC0000135: 'a Windows system file (DLL) is missing',
    0xC0000005: 'the engine crashed (access violation)',
    0xC0000409: 'the engine crashed (stack buffer overrun)',
    0xC0000142: 'the engine could not start (DLL init failed)',
  };
  const tail = String(stderr || '').trim().split(/\r?\n/).filter(Boolean).slice(-2).join(' | ').slice(0, 220);
  const base = code !== null && known[code] ? known[code] : code !== null ? `exit code 0x${code.toString(16).toUpperCase()}` : String(err.message || err).split('\n')[0].slice(0, 160);
  return tail ? `${base} — ${tail}` : base;
}
function ffmpegPath() {
  return path.join(nativeDir(), process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
}
// Which whisper build works on this PC: 'fast' (AVX2) or 'compat' (older CPUs).
let whisperVariant = null;
function whisperVariantFile() { return path.join(app.getPath('userData'), 'whisper-variant.txt'); }
function loadWhisperVariant() {
  if (whisperVariant) return whisperVariant;
  try { whisperVariant = fs.readFileSync(whisperVariantFile(), 'utf8').trim() || null; } catch { whisperVariant = null; }
  return whisperVariant;
}
function saveWhisperVariant(v) {
  whisperVariant = v;
  try { fs.writeFileSync(whisperVariantFile(), v); } catch { /* ignore */ }
}
function nativeModelPath() {
  return path.join(nativeDir(), 'ggml-tiny.en.bin');
}

// ─── Video export folder ─────────────────────────────────────────
// The renderer triggers a normal browser download for the finished MP4; we
// intercept it here and save it into the user's chosen folder (remembered
// across projects), then reveal it in the file manager so it's never "lost".
let exportDir = null;

function defaultExportDir() {
  try { return app.getPath('videos'); } catch { /* fall through */ }
  try { return app.getPath('downloads'); } catch { return app.getPath('home'); }
}

ipcMain.handle('get-export-dir', () => exportDir || defaultExportDir());
ipcMain.handle('set-export-dir', (_e, dir) => { if (typeof dir === 'string' && dir) exportDir = dir; return exportDir; });
ipcMain.handle('pick-export-dir', async () => {
  const res = await dialog.showOpenDialog({
    title: 'Choose where to save exported videos',
    defaultPath: exportDir || defaultExportDir(),
    properties: ['openDirectory', 'createDirectory'],
  });
  if (res.canceled || res.filePaths.length === 0) return null;
  exportDir = res.filePaths[0];
  return exportDir;
});
ipcMain.handle('reveal-path', (_e, p) => { if (p) shell.showItemInFolder(p); });

// ─── Free stock media (Pexels / Pixabay / Wikimedia Commons / Openverse) ───
// Fetched here in the main process: no browser CORS limits. Only these hosts
// are allowed, so the renderer can't use this as a general proxy.
const STOCK_HOSTS = /(^|\.)(pexels\.com|pixabay\.com|wikimedia\.org|openverse\.org|staticflickr\.com|flickr\.com|wikipedia\.org|rawpixel\.com|smithsonianmag\.com|si\.edu|nypl\.org|europeana\.eu|stocksnap\.io|metmuseum\.org|clevelandart\.org|brooklynmuseum\.org)$/i;
ipcMain.handle('net-fetch', async (_e, { url, headers, as }) => {
  let u;
  try { u = new URL(url); } catch { return { ok: false, status: 0 }; }
  if (u.protocol !== 'https:' || !STOCK_HOSTS.test(u.hostname)) return { ok: false, status: 403 };
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'AutoCapcut/2.0 (desktop video editor)', ...(headers || {}) }, redirect: 'follow' });
    const contentType = res.headers.get('content-type') || '';
    if (!res.ok) return { ok: false, status: res.status };
    if (as === 'buffer') {
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > 40 * 1024 * 1024) return { ok: false, status: 413 };
      return { ok: true, status: res.status, contentType, data: new Uint8Array(buf) };
    }
    return { ok: true, status: res.status, contentType, data: await res.json() };
  } catch (err) {
    return { ok: false, status: 0, error: String(err && err.message || err) };
  }
});

// ─── Streaming export to disk (memory-safe for long videos) ──────
let exportFd = null;
let exportSavePath = null;

function closeExportFd() {
  if (exportFd !== null) { try { fs.closeSync(exportFd); } catch { /* ignore */ } exportFd = null; }
}

ipcMain.handle('export-stream-open', (_e, { filename }) => {
  closeExportFd();
  const dir = exportDir || defaultExportDir();
  fs.mkdirSync(dir, { recursive: true });
  exportSavePath = path.join(dir, filename);
  exportFd = fs.openSync(exportSavePath, 'w');
  return exportSavePath;
});
ipcMain.handle('export-stream-write', (_e, { chunk, position }) => {
  if (exportFd === null) throw new Error('No export file is open');
  const buf = Buffer.from(chunk); // chunk arrives as a Uint8Array/ArrayBuffer
  // Explicit position makes writes order-independent; throws ENOSPC if full.
  fs.writeSync(exportFd, buf, 0, buf.length, position);
  return true;
});
ipcMain.handle('export-stream-close', () => {
  closeExportFd();
  const p = exportSavePath;
  if (p) shell.showItemInFolder(p);
  return p;
});
ipcMain.handle('export-stream-abort', () => {
  closeExportFd();
  try { if (exportSavePath) fs.unlinkSync(exportSavePath); } catch { /* ignore */ }
  exportSavePath = null;
  return true;
});

ipcMain.handle('native-available', () => {
  try {
    return whisperOrder().length > 0 && fs.existsSync(nativeModelPath());
  } catch {
    return false;
  }
});

function runWhisper(bin, model, wavPath, outBase) {
  const threads = Math.max(2, Math.min(os.cpus().length || 4, 8));
  return new Promise((resolve, reject) => {
    execFile(
      bin,
      ['-m', model, '-f', wavPath, '-oj', '-of', outBase, '-ml', '1', '-np', '-t', String(threads)],
      // A 1-minute chunk takes seconds; 4 minutes means this build is stuck → try the next one.
      { maxBuffer: 64 * 1024 * 1024, windowsHide: true, timeout: 4 * 60 * 1000, cwd: nativeDir() },
      (err, _stdout, stderr) => (err ? reject(Object.assign(err, { stderrText: stderr })) : resolve(undefined)),
    );
  });
}

ipcMain.handle('native-transcribe', async (_event, { wavBuffer }) => {
  const model = nativeModelPath();
  const order = whisperOrder();
  if (!order.length || !fs.existsSync(model)) {
    return { ok: false, error: 'Bundled transcription engine not found — your antivirus may have removed it.' };
  }
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const wavPath = path.join(os.tmpdir(), `autocapcut-${stamp}.wav`);
  const outBase = path.join(os.tmpdir(), `autocapcut-${stamp}-out`);
  const jsonPath = `${outBase}.json`;
  const errors = [];
  try {
    fs.writeFileSync(wavPath, Buffer.from(wavBuffer));
    for (const [variant, bin] of order) {
      try {
        try { fs.unlinkSync(jsonPath); } catch { /* none */ }
        await runWhisper(bin, model, wavPath, outBase);
        if (!fs.existsSync(jsonPath)) throw Object.assign(new Error('engine finished but wrote no result'), { stderrText: '' });
        const parsed = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
        if (whisperVariant !== variant) saveWhisperVariant(variant);
        const words = (parsed.transcription || []).map((s) => ({
          word: (s.text || '').trim(),
          start: (s.offsets?.from ?? 0) / 1000,
          end: (s.offsets?.to ?? 0) / 1000,
        })).filter((w) => w.word.length > 0);
        return { ok: true, words, engine: variant, failed: errors };
      } catch (err) {
        // e.g. illegal instruction on an older CPU, antivirus block, hang → try the next build
        errors.push(`${variant}: ${explainWhisperError(err, err && err.stderrText)}`);
      }
    }
    return { ok: false, error: errors.join(' · ') };
  } finally {
    for (const f of [wavPath, jsonPath]) {
      try { fs.unlinkSync(f); } catch { /* ignore */ }
    }
  }
});

/** Run every bundled engine build on 2 s of a quiet tone and report which work and how fast. */
ipcMain.handle('native-selftest', async () => {
  const model = nativeModelPath();
  const results = [];
  if (!fs.existsSync(model)) return { ok: false, results, error: 'speech model file missing' };
  const sr = 16000, n = sr * 2, buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(sr, 24);
  buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin(2 * Math.PI * 220 * i / sr) * 800), 44 + i * 2);
  const stamp = `${Date.now()}-test`;
  const wavPath = path.join(os.tmpdir(), `autocapcut-${stamp}.wav`);
  const outBase = path.join(os.tmpdir(), `autocapcut-${stamp}-out`);
  try {
    fs.writeFileSync(wavPath, buf);
    for (const [variant, bin] of [['fast', nativeBinPath()], ['proven', nativeProvenBinPath()], ['compat', nativeCompatBinPath()]]) {
      if (!fs.existsSync(bin)) { results.push({ variant, ok: false, error: 'not included in this build' }); continue; }
      const t0 = Date.now();
      try { await runWhisper(bin, model, wavPath, outBase); results.push({ variant, ok: fs.existsSync(`${outBase}.json`), ms: Date.now() - t0 }); }
      catch (err) { results.push({ variant, ok: false, ms: Date.now() - t0, error: explainWhisperError(err, err && err.stderrText) }); }
      try { fs.unlinkSync(`${outBase}.json`); } catch { /* none */ }
    }
  } finally { try { fs.unlinkSync(wavPath); } catch { /* ignore */ } }
  const okOne = results.find((r) => r.ok);
  if (okOne && !results.find((r) => r.ok && r.variant === loadWhisperVariant())) saveWhisperVariant(okOne.variant);
  return { ok: !!okOne, results, cpus: os.cpus().length, cpu: (os.cpus()[0] || {}).model || '' };
});

// ─── FFmpeg export engine (fast, every frame, uses the PC's video engine) ───
require('./ffexport.cjs').register({
  ffmpegPath,
  exportDirOf: () => exportDir || defaultExportDir(),
  log: (m) => { try { console.log(m); } catch { /* ignore */ } },
});

// ─── Media conversion (any image/video format → JPG / MP4) ───────
ipcMain.handle('convert-available', () => { try { return fs.existsSync(ffmpegPath()); } catch { return false; } });
ipcMain.handle('convert-media', async (_event, { name, data, kind }) => {
  const bin = ffmpegPath();
  if (!fs.existsSync(bin)) return { ok: false, error: 'converter not bundled' };
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const ext = (String(name).match(/\.[a-z0-9]{1,5}$/i) || ['.bin'])[0];
  const inPath = path.join(os.tmpdir(), `ac-in-${stamp}${ext}`);
  const outPath = path.join(os.tmpdir(), `ac-out-${stamp}${kind === 'video' ? '.mp4' : '.jpg'}`);
  try {
    fs.writeFileSync(inPath, Buffer.from(data));
    const args = kind === 'video'
      ? ['-y', '-hide_banner', '-loglevel', 'error', '-i', inPath, '-map', '0:v:0', '-map', '0:a:0?', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21',
         '-pix_fmt', 'yuv420p', '-vf', "scale='min(1920,iw)':-2", '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', outPath]
      : ['-y', '-hide_banner', '-loglevel', 'error', '-i', inPath, '-frames:v', '1', '-q:v', '2', outPath];
    await new Promise((resolve, reject) => {
      execFile(bin, args, { windowsHide: true, timeout: 30 * 60 * 1000, maxBuffer: 16 * 1024 * 1024 }, (err, _o, stderr) => (err ? reject(new Error(String(stderr || err.message).slice(0, 300))) : resolve(undefined)));
    });
    const out = fs.readFileSync(outPath);
    return { ok: true, data: new Uint8Array(out), type: kind === 'video' ? 'video/mp4' : 'image/jpeg' };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : String(err) };
  } finally {
    for (const f of [inPath, outPath]) { try { fs.unlinkSync(f); } catch { /* ignore */ } }
  }
});

// Online transcription via Groq's Whisper API. Runs in the main process so the
// request isn't subject to renderer CORS and the key stays out of any web origin.
ipcMain.handle('groq-transcribe', async (_event, { apiKey, wavBuffer, model }) => {
  try {
    if (!apiKey) return { ok: false, error: 'No Groq API key set.' };
    const form = new FormData();
    form.append('file', new Blob([Buffer.from(wavBuffer)], { type: 'audio/wav' }), 'audio.wav');
    form.append('model', model || 'whisper-large-v3-turbo');
    form.append('response_format', 'verbose_json');
    form.append('timestamp_granularities[]', 'word');
    form.append('timestamp_granularities[]', 'segment');
    const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: json?.error?.message || `Groq HTTP ${res.status}` };
    }
    return { ok: true, words: json.words || [], segments: json.segments || [], text: json.text || '' };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : String(err) };
  }
});

const DIST = path.join(__dirname, '..', 'dist');

// Serve the built app from a custom "app://" origin instead of file://.
// A standard, secure scheme gives the page a real same-origin context, so ES
// modules and WASM load correctly — file:// blocks module scripts as
// cross-origin. Relative asset paths (vite base './') resolve against
// app://local/ automatically.
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true },
  },
]);

function resolveWithinDist(pathname) {
  const rel = decodeURIComponent(pathname).replace(/^\/+/, '');
  const target = path.join(DIST, rel || 'index.html');
  // Prevent path traversal outside dist.
  if (!target.startsWith(DIST)) return path.join(DIST, 'index.html');
  return target;
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 600,
    backgroundColor: '#0a0a0a',
    autoHideMenuBar: true,
    title: 'AutoCapcut',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
      preload: path.join(__dirname, 'preload.cjs'),
      // Keep timers/rendering running at full speed when the window is
      // minimized or in the background, so a video export never stalls.
      backgroundThrottling: false,
    },
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.loadURL('app://local/index.html');
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);

  protocol.handle('app', (request) => {
    const { pathname } = new URL(request.url);
    const filePath = resolveWithinDist(pathname);
    return net.fetch(pathToFileURL(filePath).toString());
  });

  // Allow the File System Access API (folder/file pickers) inside the app.
  session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => {
    callback(true);
  });
  session.defaultSession.setPermissionCheckHandler(() => true);

  // Save exported videos into the chosen folder and reveal them afterwards.
  session.defaultSession.on('will-download', (_event, item) => {
    const dir = exportDir || defaultExportDir();
    try { fs.mkdirSync(dir, { recursive: true }); } catch { /* ignore */ }
    const savePath = path.join(dir, item.getFilename());
    item.setSavePath(savePath);
    item.once('done', (_e, state) => {
      const wc = BrowserWindow.getAllWindows()[0]?.webContents;
      if (state === 'completed') {
        if (wc) wc.send('export-saved', savePath);
        shell.showItemInFolder(savePath);
      } else if (wc) {
        wc.send('export-save-failed', String(state));
      }
    });
  });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
