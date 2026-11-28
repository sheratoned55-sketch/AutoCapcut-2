const { contextBridge, ipcRenderer } = require('electron');

// Bridge for online (Groq) transcription. The actual HTTPS request runs in the
// main process (no browser CORS restrictions, and the API key never touches a
// web origin). The renderer sends WAV bytes + the user's key and gets words back.
contextBridge.exposeInMainWorld('autocapcut', {
  groqTranscribe: (apiKey, wavBuffer, model) =>
    ipcRenderer.invoke('groq-transcribe', { apiKey, wavBuffer, model }),
  // Native offline transcription (whisper.cpp) — fast, local, free.
  nativeAvailable: () => ipcRenderer.invoke('native-available'),
  nativeTranscribe: (wavBuffer) => ipcRenderer.invoke('native-transcribe', { wavBuffer }),
  nativeSelfTest: () => ipcRenderer.invoke('native-selftest'),
  // Video export folder (remembered across projects) + reveal in file manager.
  getExportDir: () => ipcRenderer.invoke('get-export-dir'),
  setExportDir: (dir) => ipcRenderer.invoke('set-export-dir', dir),
  pickExportDir: () => ipcRenderer.invoke('pick-export-dir'),
  revealPath: (p) => ipcRenderer.invoke('reveal-path', p),
  onExportSaved: (cb) => ipcRenderer.on('export-saved', (_e, p) => cb(p)),
  onExportSaveFailed: (cb) => ipcRenderer.on('export-save-failed', (_e, reason) => cb(reason)),
  // Streaming export: write the MP4 to disk chunk-by-chunk (memory-safe).
  exportStreamOpen: (filename) => ipcRenderer.invoke('export-stream-open', { filename }),
  exportStreamWrite: (chunk, position) => ipcRenderer.invoke('export-stream-write', { chunk, position }),
  exportStreamClose: () => ipcRenderer.invoke('export-stream-close'),
  exportStreamAbort: () => ipcRenderer.invoke('export-stream-abort'),
  // Free stock media search/download (allow-listed hosts only).
  netFetch: (url, headers, as) => ipcRenderer.invoke('net-fetch', { url, headers, as }),
  // Convert any image/video format to JPG/MP4 with the bundled ffmpeg.
  convertAvailable: () => ipcRenderer.invoke('convert-available'),
  convertMedia: (name, data, kind) => ipcRenderer.invoke('convert-media', { name, data, kind }),
});
