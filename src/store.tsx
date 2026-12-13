import { createContext, useContext, useEffect, useRef, useState, ReactNode, useCallback } from 'react';
import { Project, Segment, MediaItem, Clip, TranscriptWord, PipelineStep, FolderRefs, AudioPart, ProjectMode, CapCutTemplate, AppSettings, ClipAnim, ClipAnimationConfig, ClipTransition, AnimCategory, VideoExportSettings, AspectRatio, Recipe, CaptionStyleDef, GeneratedVisual, ScanReport } from './types';
import { saveProject, getAllProjects, deleteProject, getHandle, getBlob, saveBlob, saveHandle, getStorageEstimate, saveTemplate, getAllTemplates, deleteTemplate, getSetting, setSetting } from './lib/db';
import { genId, isAudioFile, isImageFile, isVideoFile, verifyPermission, readFileFromHandle, pickFolder, requestReadPermissions, listDirFiles, fileFromDir } from './lib/fs';
import { decodeAndConcatAudio, detectSilences, snapToSilence, transcribeAudio, alignAllSegments, loadWhisperModel, decodeAudioParts, buildPartOffsets, transcribeAudioParts } from './lib/audio';
import { transcribeOnline, onlineAvailable } from './lib/online';
import { transcribeNative, nativeAvailable } from './lib/native';
import { parseMediaName, naturalSort, buildTimeline } from './lib/matching';
import { exportCapCutDraft, exportSrtCsv, importTemplateFromFolder, simulateExportWithMockTemplate, ValidationReport } from './lib/export';
import { exportVideo as renderVideoToMp4, DrawSource, CancelSignal, frameDims } from './lib/render';
import { SourceWindow, SharedDecoder } from './lib/exportsources';
import { FramePool, canRenderInParallel, workerCount, mainThreadMask } from './lib/exportpool';
import { DEFAULT_GRADE } from './lib/fx';
import type { GradePresetId } from './types';

/** Per session: which draws faster on this computer (graphics chip or CPU), per output size. */
const renderChoice = new Map<string, { mode: 'gpu' | 'cpu'; why: string }>();
import { exportWithFfmpeg, pickFfmpegEncoder, FfmpegBridge, FfxPref } from './lib/ffrender';
import { exportLive } from './lib/exportlive';
import { catalogFor } from './lib/animations';
import { composeProject, buildRenderCtx, templatePhotoIds, findMedia } from './lib/compose';
import { AudioMixer, computeSilenceCuts, decodeToRate, duckEnvelope, DEFAULT_AUDIO_MIX } from './lib/audiomix';
import { placeUnnumbered } from './lib/mediaorder';
import { segmentsFromTranscript, segmentsFromTranscriptN, generateVisualBlob, pickDesign, keywordsFor, VISUAL_DESIGNS, VisualDesignId } from './lib/visuals';
import { searchStock, downloadStock, toMediaSource, queriesFor, StockResult, searchStockVideo, downloadStockVideo } from './lib/stock';
import { videoStyle, buildAutoTemplates } from './lib/videostyles';
import { isConvertibleImage, isConvertibleVideo, convertMedia, probeVideo } from './lib/convert';

export interface VideoExportState {
  active: boolean;
  progress: number;
  message: string;
  error?: string;
  done?: boolean;
}

export interface AutoJobState {
  stage: 'transcribe' | 'visuals' | 'timeline' | 'style' | 'done' | 'error' | 'cancelled';
  message: string;
  progress: number;
  segments: { index: number; status: 'pending' | 'searching' | 'downloaded' | 'not-found' | 'making' | 'done' | 'own'; keywords: string[]; provider?: string }[];
  error?: string;
}

interface LogEntry {
  time: number;
  message: string;
  level: 'info' | 'warn' | 'error';
}

interface StoreContextValue {
  projects: Project[];
  currentProject: Project | null;
  logs: LogEntry[];
  storageInfo: { usage: number; quota: number };
  loading: boolean;
  whisperModelProgress: number;
  loadProjects: () => Promise<void>;
  createProject: (name: string, folders: FolderRefs) => Promise<Project>;
  openProject: (id: string) => Promise<void>;
  closeProject: () => void;
  removeProject: (id: string) => Promise<void>;
  updateProject: (updates: Partial<Project>) => Promise<void>;
  updateSegments: (segments: Segment[]) => Promise<void>;
  retimeSegments: (segments: Segment[]) => Promise<void>;
  runPipeline: () => Promise<void>;
  skipTranscription: () => void;
  /** Transcribe the voiceover for captions only — segments, media and timing are left exactly as they are. */
  transcribeForCaptions: () => Promise<boolean>;
  captionJob: { message: string; progress: number } | null;
  reconnectFolders: () => Promise<void>;
  exportDraft: (draftsRoot: string, template: CapCutTemplate | null) => Promise<{ blob: Blob; report: ValidationReport; draftMeta: any }>;
  exportFallback: () => Promise<Blob>;
  simulateTestExport: (draftsRoot: string) => Promise<void>;
  // ─── Animations (standalone) ───
  setClipAnimation: (mediaId: string, slot: AnimCategory, anim: ClipAnim | null) => Promise<void>;
  applyAnimation: (slot: AnimCategory, anim: ClipAnim, mediaIds?: string[]) => Promise<void>;
  applyAnimationSequence: (items: { slot: AnimCategory; anim: ClipAnim }[], mediaIds?: string[]) => Promise<void>;
  applyRandomAnimation: (slot: AnimCategory, base: { duration: number; fullDuration: boolean }, mediaIds?: string[], pool?: string[]) => Promise<void>;
  clearClipAnimations: (mediaId: string) => Promise<void>;
  clearAllAnimations: () => Promise<void>;
  toggleFavoriteAnimation: (animId: string) => Promise<void>;
  setAnimationSpeed: (animId: string, speed: number) => Promise<void>;
  adjustClipSpeed: (mediaId: string, factor: number) => Promise<void>;
  resetClipSpeed: (mediaId: string) => Promise<void>;
  // ─── Transitions ───
  setTransition: (mediaId: string, trans: ClipTransition | null) => Promise<void>;
  applyTransition: (trans: ClipTransition, mediaIds?: string[]) => Promise<void>;
  clearAllTransitions: () => Promise<void>;
  setTransitionDuration: (transId: string, duration: number) => Promise<void>;
  // ─── Video export (lifted so it survives tab switches) ───
  videoExportState: VideoExportState | null;
  lastExportStats: { at: number; text: string; fps: number; encoder: string } | null;
  startVideoExport: (settings: VideoExportSettings) => Promise<void>;
  cancelVideoExport: () => void;
  /** Desktop app: chosen export folder + last saved file + helpers. */
  nativeExport: boolean;
  videoExportFolder: string | null;
  lastExportPath: string | null;
  pickVideoExportFolder: () => Promise<void>;
  revealLastExport: () => void;
  exportVideo: (settings: VideoExportSettings, onProgress: (f: number, m: string) => void, signal: CancelSignal, nativeSink?: { write: (chunk: Uint8Array, position: number) => Promise<unknown> }, forceSoftware?: boolean, ff?: { filename: string }) => Promise<Blob | null | { path: string }>;
  importTemplate: () => Promise<CapCutTemplate | null>;
  templates: CapCutTemplate[];
  loadTemplates: () => Promise<void>;
  removeTemplate: (id: string) => Promise<void>;
  settings: AppSettings | null;
  loadSettings: () => Promise<void>;
  saveSettings: (settings: AppSettings) => Promise<void>;
  addLog: (message: string, level?: 'info' | 'warn' | 'error') => void;
  clearLogs: () => void;
  // ─── v2 ───
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  saveState: 'saved' | 'saving';
  startMultiExport: (settings: VideoExportSettings, ratios: AspectRatio[]) => Promise<void>;
  setMusic: (file: File | null) => Promise<void>;
  detectSilence: (thresholdDb: number, minGap: number) => Promise<number>;
  clearSilence: () => Promise<void>;
  saveRecipe: (name: string) => Promise<void>;
  applyRecipe: (id: string) => Promise<void>;
  deleteRecipe: (id: string) => Promise<void>;
  saveCaptionPreset: (style: CaptionStyleDef) => Promise<void>;
  deleteCaptionPreset: (id: string) => Promise<void>;
  autoJob: AutoJobState | null;
  pendingAutoBuild: boolean;
  queueAutoBuild: () => void;
  runAutoBuild: () => Promise<void>;
  cancelAutoBuild: () => void;
  dismissAutoJob: () => void;
  regenerateVisual: (segIndex: number) => Promise<void>;
  setSegmentOwnMedia: (segIndex: number, files: File[], mode?: 'replace' | 'append') => Promise<void>;
  replaceMedia: (targets: { segIndex: number; mediaId: string }[], how: 'image' | 'video' | 'gap' | 'files', files?: File[]) => Promise<{ replaced: number; failed: number }>;
  removeSegmentMedia: (segIndex: number, mediaId: string) => Promise<void>;
  fillMissingWithVisuals: () => Promise<void>;
  refetchSegment: (segIndex: number, query?: string) => Promise<boolean>;
  /** what the last media-folder scan found / skipped */
  scanReport: ScanReport | null;
  rescanMedia: () => Promise<ScanReport | null>;
  fillMissingWithStock: () => Promise<number>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

/** Project fields that count as user edits (undo/redo). */
const EDIT_KEYS = ['name', 'segments', 'clips', 'clipAnimations', 'transitions', 'videoExport', 'captions', 'templateInstances', 'templateLook', 'grade', 'autoAnimation', 'audioMix', 'silence', 'docStyle'];

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used within StoreProvider');
  return ctx;
}

function blankProject(name: string, folders: FolderRefs): Project {
  const now = Date.now();
  return {
    id: genId(),
    name,
    createdAt: now,
    updatedAt: now,
    folders,
    segments: [],
    clips: [],
    audioDuration: 0,
    audioPartDurations: [],
    transcript: [],
    pipelineSteps: defaultPipelineSteps(),
    processed: false,
    // Captions on by default — they follow your voiceover word by word.
    captions: { enabled: true, styleId: 'karaoke', animate: true },
    // Professional sound design on by default: a sound on every image change,
    // transition, template text and caption keyword (all made in-app).
    audioMix: { ...DEFAULT_AUDIO_MIX, sfx: { ...DEFAULT_AUDIO_MIX.sfx, smart: true, flavor: 'documentary', everyCut: true, templateText: true, keywordDensity: 'some' } },
  };
}

function defaultPipelineSteps(): PipelineStep[] {
  return [
    { key: 'load', label: 'Loading audio', status: 'pending', progress: 0 },
    { key: 'transcribe', label: 'Transcribing audio', status: 'pending', progress: 0 },
    { key: 'align', label: 'Aligning segments', status: 'pending', progress: 0 },
    { key: 'scan', label: 'Scanning media folders', status: 'pending', progress: 0 },
    { key: 'build', label: 'Building timeline', status: 'pending', progress: 0 },
    { key: 'ready', label: 'Ready', status: 'pending', progress: 0 },
  ];
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [currentProject, setCurrentProject] = useState<Project | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [storageInfo, setStorageInfo] = useState({ usage: 0, quota: 0 });
  const [loading, setLoading] = useState(false);
  const [whisperModelProgress, setWhisperModelProgress] = useState(0);
  const [templates, setTemplates] = useState<CapCutTemplate[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const appSettingsRef = useRef<AppSettings | null>(null);
  appSettingsRef.current = settings;
  const [videoExportState, setVideoExportState] = useState<VideoExportState | null>(null);
  const [lastExportStats, setLastExportStats] = useState<{ at: number; text: string; fps: number; encoder: string } | null>(null);
  const exportCancelRef = useRef<CancelSignal>({ cancelled: false });
  const nativeBridge = (typeof window !== 'undefined' ? (window as any).autocapcut : null) || null;
  const nativeExport = !!(nativeBridge && nativeBridge.getExportDir);
  const [videoExportFolder, setVideoExportFolder] = useState<string | null>(null);
  const [lastExportPath, setLastExportPath] = useState<string | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // v2: latest project (sync), undo/redo history, save status
  const latestRef = useRef<Project | null>(null);
  const historyRef = useRef<{ past: { snap: Partial<Project>; sig: string; at: number }[]; future: Partial<Project>[] }>({ past: [], future: [] });
  const skipHistoryRef = useRef(false);
  const [historyVersion, setHistoryVersion] = useState(0);
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  const resetHistory = () => { historyRef.current = { past: [], future: [] }; setHistoryVersion((v) => v + 1); };
  // Lets the user bail out of a slow transcription and fall back to even timing.
  const cancelTranscribeRef = useRef(false);
  const skipTranscription = useCallback(() => { cancelTranscribeRef.current = true; }, []);
  // Folder handles cached at open time so we can request their permission
  // synchronously on the Process click (before the click's activation expires).
  const projectHandlesRef = useRef<FileSystemHandle[]>([]);
  const cacheProjectHandles = useCallback(async (project: Project) => {
    const ids: string[] = [];
    const f = project.folders;
    if (f?.mode === 'native') {
      f.audioParts?.forEach((p) => p.handleId && ids.push(p.handleId));
      if (f.imagesHandleId) ids.push(f.imagesHandleId);
      if (f.videosHandleId) ids.push(f.videosHandleId);
    }
    const handles: FileSystemHandle[] = [];
    for (const id of ids) {
      const h = await getHandle(id);
      if (h) handles.push(h);
    }
    projectHandlesRef.current = handles;
  }, []);

  const addLog = useCallback((message: string, level: 'info' | 'warn' | 'error' = 'info') => {
    setLogs((prev) => [...prev.slice(-200), { time: Date.now(), message, level }]);
  }, []);

  const clearLogs = useCallback(() => setLogs([]), []);

  const loadProjects = useCallback(async () => {
    const all = await getAllProjects();
    setProjects(all.sort((a, b) => b.updatedAt - a.updatedAt));
    const storage = await getStorageEstimate();
    setStorageInfo(storage);
  }, []);

  const persist = useCallback((project: Project) => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    setSaveState('saving');
    saveTimer.current = setTimeout(() => {
      saveProject({ ...project, updatedAt: Date.now() }).finally(() => setSaveState('saved'));
    }, 500);
  }, []);

  const updateProject = useCallback(async (updates: Partial<Project>) => {
    // Record undo history for user edits (pipeline progress updates are skipped).
    if (!('pipelineSteps' in updates) && !skipHistoryRef.current) {
      const cur = latestRef.current;
      const keys = Object.keys(updates).filter((k) => EDIT_KEYS.includes(k));
      if (cur && keys.length) {
        const snap: any = {};
        keys.forEach((k) => { snap[k] = (cur as any)[k]; });
        const h = historyRef.current;
        const sig = keys.sort().join(',');
        const now = Date.now();
        const last = h.past[h.past.length - 1];
        if (last && last.sig === sig && now - last.at < 700) last.at = now; // coalesce slider drags / typing
        else { h.past.push({ snap, sig, at: now }); if (h.past.length > 100) h.past.shift(); }
        h.future = [];
        setHistoryVersion((v) => v + 1);
      }
    }
    if (latestRef.current) latestRef.current = { ...latestRef.current, ...updates };
    setCurrentProject((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...updates, updatedAt: Date.now() };
      latestRef.current = next;
      persist(next);
      return next;
    });
  }, [persist]);

  const createProject = useCallback(async (name: string, folders: FolderRefs): Promise<Project> => {
    const project = blankProject(name, folders);
    await saveProject(project);
    setProjects((prev) => [project, ...prev]);
    latestRef.current = project;
    resetHistory();
    setCurrentProject(project);
    cacheProjectHandles(project);
    return project;
  }, [cacheProjectHandles]);

  const openProject = useCallback(async (id: string) => {
    setLoading(true);
    try {
      const all = await getAllProjects();
      const project = all.find((p) => p.id === id);
      if (project) {
        latestRef.current = project;
        resetHistory();
        setCurrentProject(project);
        addLog(`Opened project: ${project.name}`);
        cacheProjectHandles(project);
      }
    } finally {
      setLoading(false);
    }
  }, [addLog, cacheProjectHandles]);

  const closeProject = useCallback(() => {
    // flush the pending save, then refresh the project list for Home
    const cur = latestRef.current;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    latestRef.current = null;
    resetHistory();
    setCurrentProject(null);
    (cur ? saveProject({ ...cur, updatedAt: Date.now() }) : Promise.resolve()).then(() => loadProjects());
  }, [loadProjects]);

  const removeProject = useCallback(async (id: string) => {
    await deleteProject(id);
    setProjects((prev) => prev.filter((p) => p.id !== id));
    if (currentProject?.id === id) setCurrentProject(null);
    const storage = await getStorageEstimate();
    setStorageInfo(storage);
  }, [currentProject]);

  const updateSegments = useCallback(async (segments: Segment[]) => {
    await updateProject({ segments });
  }, [updateProject]);

  // Apply new segment timings and rebuild the timeline (clips) from them, so the
  // export reflects the change — used by the per-image "timing fix" tool.
  const retimeSegments = useCallback(async (segments: Segment[]) => {
    const clips = buildTimeline(segments);
    await updateProject({ segments, clips });
    addLog('Re-timed selected images and rebuilt the timeline.');
  }, [updateProject, addLog]);

  // ─── Resolve audio blob from project ─────────────────────
  const resolveAudioBlob = useCallback(async (project: Project): Promise<Blob | null> => {
    const parts = project.folders.audioParts;
    if (!parts || parts.length === 0) return null;

    if (project.folders.mode === 'native') {
      const blobs: Blob[] = [];
      for (const part of parts) {
        if (part.handleId) {
          const handle = await getHandle(part.handleId) as FileSystemFileHandle | undefined;
          if (handle) {
            if (!(await verifyPermission(handle))) return null;
            blobs.push(await handle.getFile());
          }
        }
      }
      if (blobs.length === 1) return blobs[0];
      // concat multiple — return combined via AudioBuffer later
      return blobs[0]; // first blob, decodeAndConcat handles all
    } else {
      // fallback mode — get all blobs
      const blobs: Blob[] = [];
      for (const part of parts) {
        if (part.blobId) {
          const blob = await getBlob(part.blobId);
          if (blob) blobs.push(blob);
        }
      }
      return blobs[0] || null;
    }
  }, []);

  const resolveAllAudioBlobs = useCallback(async (project: Project): Promise<Blob[]> => {
    const parts = project.folders.audioParts;
    if (!parts || parts.length === 0) return [];

    const blobs: Blob[] = [];
    if (project.folders.mode === 'native') {
      for (const part of parts) {
        if (part.handleId) {
          const handle = await getHandle(part.handleId) as FileSystemFileHandle | undefined;
          if (handle) {
            if (!(await verifyPermission(handle))) continue;
            blobs.push(await handle.getFile());
          }
        } else if (part.blobId) {
          // dropped/picked audio stored as a blob in a native-mode project
          const blob = await getBlob(part.blobId);
          if (blob) blobs.push(blob);
        }
      }
    } else {
      for (const part of parts) {
        if (part.blobId) {
          const blob = await getBlob(part.blobId);
          if (blob) blobs.push(blob);
        }
      }
    }
    return blobs;
  }, []);

  // ─── Scan media folders ──────────────────────────────────
  const [scanReport, setScanReport] = useState<ScanReport | null>(null);
  // A report belongs to one project — don't show the last project's report on the next one.
  const scanFor = currentProject?.id;
  useEffect(() => { setScanReport(null); }, [scanFor]);
  /**
   * Make sure a picked file is usable: videos are probed (e.g. HEVC/H.265 that
   * this PC can't decode) and anything undecodable is converted once and
   * cached under `cacheKey`. Returns null when it can't be made usable.
   */
  const prepareMedia = useCallback(async (file: File, kind: 'image' | 'video', cacheKey: string, mustConvert: boolean):
    Promise<{ file: File; kind: 'image' | 'video'; blobId?: string; converted: boolean; duration?: number } | null> => {
    let need = mustConvert;
    let duration: number | undefined;
    if (!need && kind === 'video') { const pr = await probeVideo(file); duration = pr.duration; need = !pr.playable; }
    if (!need) return { file, kind, converted: false, duration };
    let conv = (await getBlob(cacheKey)) as File | undefined;
    let fresh = false;
    if (!conv) {
      try { conv = await convertMedia(file, kind); await saveBlob(cacheKey, conv); fresh = true; }
      catch (e: any) { addLog(`Could not convert ${file.name}: ${e.message}`, 'warn'); return null; }
    }
    if (kind === 'video') duration = (await probeVideo(conv)).duration;
    return { file: conv, kind, blobId: cacheKey, converted: fresh, duration };
  }, [addLog]);
  /** Move the names placed by placeUnnumbered from "unnumbered" to "ordered" and count them. */
  const noteOrdered = (report: ScanReport, items: MediaItem[], placed: string[]) => {
    if (!placed.length) return;
    report.ordered = [...(report.ordered || []), ...placed];
    const done = new Set(items.filter((it) => it.unnumbered && it.segment > 0).map((it) => it.handlePath || it.name));
    report.unnumbered = report.unnumbered.filter((p) => !done.has(p) && !done.has(p.split('/').pop() || p));
    for (const it of items) if (it.unnumbered && it.segment > 0) { if (it.kind === 'image') report.images++; else report.videos++; }
  };
  const scanMediaFolders = useCallback(async (project: Project): Promise<MediaItem[]> => {
    // Same matching as before (file number → segment). Additions: both folders
    // accept images AND videos, subfolders are scanned, more name styles are
    // understood, and every skipped file is reported instead of vanishing.
    const items: MediaItem[] = [];
    const report: ScanReport = { at: Date.now(), images: 0, videos: 0, unnumbered: [], unsupported: [], noSegment: [], denied: [], converted: [], convertFailed: [] };
    const consider = async (name: string, path: string, getFile: () => Promise<File>, extra: Partial<MediaItem>) => {
      const base = path.split('/').pop() || name;
      let img = isImageFile(base), vid = isVideoFile(base);
      const convImg = !img && isConvertibleImage(base), convVid = !vid && isConvertibleVideo(base);
      if (!img && !vid && !convImg && !convVid) { if (!isAudioFile(base) && !/^(desktop\.ini|thumbs\.db)$/i.test(base)) report.unsupported.push(path); return; }
      const parsed = parseMediaName(base);
      // No number in the name → still used: placed in name order into empty segments below.
      const unnum = !parsed ? { unnumbered: true } : {};
      const seg = parsed ? parsed.segment : 0, sub = parsed ? parsed.subIndex : 0;
      let file = await getFile();
      const prep = await prepareMedia(file, (img || convImg) ? 'image' : 'video', `conv:${project.id}:${path}:${file.size}:${file.lastModified}`, !!(convImg || convVid));
      if (!prep) { report.convertFailed!.push(path); return; }
      if (!parsed) report.unnumbered.push(path);
      if (prep.converted) report.converted!.push(path);
      file = prep.file;
      img = prep.kind === 'image'; vid = !img;
      const over = prep.blobId ? { blobId: prep.blobId } : {};
      if (img) {
        items.push({ id: genId(), kind: 'image', name: base, segment: seg, subIndex: sub, size: file.size, ...extra, ...over, ...unnum });
        if (parsed) report.images++;
      } else {
        items.push({ id: genId(), kind: 'video', name: base, segment: seg, subIndex: sub, size: file.size, duration: prep.duration, ...extra, ...over, ...unnum });
        if (parsed) report.videos++;
      }
    };

    if (project.folders.mode === 'native') {
      for (const [folder, hid] of [['images', project.folders.imagesHandleId], ['videos', project.folders.videosHandleId]] as const) {
        if (!hid) continue;
        const dirHandle = await getHandle(hid) as FileSystemDirectoryHandle | undefined;
        if (!dirHandle) continue;
        if (!(await verifyPermission(dirHandle))) { report.denied.push(dirHandle.name); continue; }
        for (const f of await listDirFiles(dirHandle)) {
          await consider(f.handle.name, f.path, () => f.handle.getFile(), { handlePath: f.path, folder });
        }
      }
    }
    // Blob-stored media (fallback mode, or files dropped into the wizard)
    for (const blobId of [...(project.folders.imagesBlobIds || []), ...(project.folders.videosBlobIds || [])]) {
      const blob = await getBlob(blobId);
      if (!blob) continue;
      const file = blob as File;
      const rel = (file as any).webkitRelativePath ? String((file as any).webkitRelativePath).split('/').slice(1).join('/') : '';
      await consider(file.name, rel || file.name, async () => file, { blobId });
    }

    if (project.segments.length) {
      const have = new Set(project.segments.map((sg) => sg.index));
      for (const it of items) if (!it.unnumbered && !have.has(it.segment)) {
        report.noSegment.push(it.name);
        if (it.kind === 'image') report.images--; else report.videos--;
      }
      noteOrdered(report, items, placeUnnumbered(items, project.segments.map((sg) => sg.index)));
    }
    setScanReport(report);
    const list = (a: string[]) => a.slice(0, 8).join(', ') + (a.length > 8 ? ` … +${a.length - 8} more` : '');
    addLog(`Media scan: ${report.images} image(s), ${report.videos} video(s) matched to segments.`);
    if (report.denied.length) addLog(`Could not read folder(s): ${report.denied.join(', ')} — click Reconnect (top bar) to grant access again.`, 'warn');
    if (report.ordered?.length) addLog(`${report.ordered.length} file(s) without a number in the name — used in name order for the empty segments: ${list(report.ordered)}`);
    if (report.unnumbered.length && project.segments.length) addLog(`${report.unnumbered.length} file(s) without a number were not needed (every segment already has numbered media): ${list(report.unnumbered)}`, 'warn');
    if (report.unsupported.length) addLog(`${report.unsupported.length} file(s) skipped — not a supported image/video (use JPG/PNG/WEBP or MP4/MOV/WEBM): ${list(report.unsupported)}`, 'warn');
    if (report.converted!.length) addLog(`Converted ${report.converted!.length} file(s) to a playable format: ${list(report.converted!)}`);
    if (report.convertFailed!.length) addLog(`${report.convertFailed!.length} file(s) could not be converted (damaged, or the converter is only in the desktop app): ${list(report.convertFailed!)}`, 'warn');
    if (report.noSegment.length) addLog(`${report.noSegment.length} file(s) have numbers higher than your segments (script has ${project.segments.length}): ${list(report.noSegment)}`, 'warn');
    return items.sort(naturalSort);
  }, [addLog, prepareMedia]);

  // ─── Run full pipeline ───────────────────────────────────
  const runPipeline = useCallback(async () => {
    if (!currentProject) return;
    let project = { ...currentProject };

    // Ask for folder permissions right now, while the Process click still counts
    // as a user gesture — the pipeline runs for minutes, so requesting later
    // (during "Scanning media folders") fails with "User activation is required".
    await requestReadPermissions(projectHandlesRef.current);

    const steps = defaultPipelineSteps();
    await updateProject({ pipelineSteps: steps, processed: false });

    try {
      // Step 1: Load audio
      steps[0].status = 'running';
      steps[0].message = 'Decoding audio files...';
      await updateProject({ pipelineSteps: [...steps] });
      addLog('Loading audio...');

      const audioBlobs = await resolveAllAudioBlobs(project);
      if (audioBlobs.length === 0) {
        steps[0].status = 'error';
        steps[0].message = 'No audio files found';
        await updateProject({ pipelineSteps: [...steps] });
        return;
      }

      const { buffer: audioBuffer, durations: partDurations } = await decodeAudioParts(audioBlobs, (done, total) => {
        steps[0].progress = (done / total) * 100;
        updateProject({ pipelineSteps: [...steps] });
      });
      const audioDuration = audioBuffer.duration;
      const offsets = buildPartOffsets(partDurations);
      steps[0].status = 'done';
      steps[0].progress = 100;
      steps[0].message = `${audioBlobs.length} part(s), ${audioDuration.toFixed(1)}s`;
      project.audioDuration = audioDuration;
      project.audioPartDurations = partDurations;
      await updateProject({ pipelineSteps: [...steps], audioDuration, audioPartDurations: partDurations });
      // Log each part + total so the user can verify all parts were loaded
      for (let i = 0; i < audioBlobs.length; i++) {
        const name = project.folders.audioParts[i]?.name || `Part ${i + 1}`;
        addLog(`Part ${i + 1}: ${name} — ${partDurations[i].toFixed(2)}s (offset ${offsets[i].toFixed(2)}s)`);
      }
      addLog(`Total audio duration: ${audioDuration.toFixed(2)}s from ${audioBlobs.length} part(s)`);

      // Step 2: Transcribe
      steps[1].status = 'running';
      steps[1].message = 'Loading Whisper model...';
      await updateProject({ pipelineSteps: [...steps] });
      addLog('Transcribing audio with Whisper...');

      let transcript: TranscriptWord[] = [];
      let usedFallback = false;
      if (project.transcript && project.transcript.length > 0) {
        addLog('Using cached transcript');
        transcript = project.transcript;
      } else {
        try {
          let started = false;
          let loggedPart = -1;
          cancelTranscribeRef.current = false;
          const useOnline =
            settings?.transcriptionMode === 'online' && !!settings?.groqApiKey && onlineAvailable();

          let engineNote = '';
          const onPartProgress = (part: number, total: number, fraction: number) => {
            started = true;
            const overall = (part + fraction) / total;
            steps[1].progress = Math.round(10 + overall * 90);
            steps[1].message = (total > 1
              ? `Transcribing audio — part ${part + 1}/${total}, ${Math.round(fraction * 100)}%`
              : `Transcribing audio — ${Math.round(fraction * 100)}%`) + engineNote;
            updateProject({ pipelineSteps: [...steps] });
            if (part !== loggedPart) {
              loggedPart = part;
              addLog(useOnline
                ? `Transcribing part ${part + 1}/${total} with Groq (online)…`
                : `Transcribing part ${part + 1}/${total}… (runs on your CPU; press “Skip transcription” for even timing)`);
            }
          };

          // Offline can use the fast bundled native engine (whisper.cpp) when
          // present, or the in-browser WASM engine as a last resort.
          const useNative = !useOnline && (await nativeAvailable());

          if (useOnline) {
            steps[1].message = 'Transcribing audio online (Groq)…';
            await updateProject({ pipelineSteps: [...steps] });
            addLog('Using Groq online transcription (fast).');
            transcript = await transcribeOnline(
              audioBlobs, offsets, settings!.groqApiKey!, onPartProgress, () => cancelTranscribeRef.current,
            );
          } else {
            let nativeDone = false;
            if (useNative) {
              try {
                steps[1].message = 'Transcribing audio (offline engine on your PC)…';
                await updateProject({ pipelineSteps: [...steps] });
                addLog('Using bundled offline engine (whisper.cpp) — free, unlimited, on your PC.');
                transcript = await transcribeNative(
                  audioBlobs, offsets, onPartProgress, () => cancelTranscribeRef.current,
                  (engine, failed) => {
                    addLog(`Offline engine running: ${engine} build.`);
                    for (const f of failed) addLog(`Engine build skipped — ${f}`, 'warn');
                  },
                );
                nativeDone = true;
              } catch (nativeErr: any) {
                if (nativeErr?.name === 'TranscriptionCancelled') throw nativeErr;
                addLog(`Fast offline engine failed (${nativeErr.message}); using the in-browser engine (slower). Tip: Home → Settings → “Test offline engine” shows why.`, 'warn');
                engineNote = ' · slower in-browser engine (fast engine failed — see Logs)';
                started = false; // show the in-browser model download progress
                steps[1].message = `Fast engine could not run (${String(nativeErr.message).slice(0, 140)}) — switching to the slower in-browser engine…`;
                updateProject({ pipelineSteps: [...steps] });
              }
            }
            if (!nativeDone) {
              transcript = await transcribeAudioParts(audioBlobs, offsets, (p) => {
                if (started) return;
                setWhisperModelProgress(p.progress);
                steps[1].message = `Loading speech model… ${Math.round(p.progress)}%`;
                steps[1].progress = Math.min(9, p.progress * 0.1);
                updateProject({ pipelineSteps: [...steps] });
              }, onPartProgress, () => cancelTranscribeRef.current);
            }
          }
          steps[1].message = `Transcribed ${transcript.length} words`;
          steps[1].progress = 100;
          await updateProject({ pipelineSteps: [...steps] });
        } catch (err: any) {
          const cancelled = err?.name === 'TranscriptionCancelled';
          addLog(
            cancelled
              ? 'Transcription skipped — using even timing across the audio instead.'
              : `Transcription failed: ${err.message}. Falling back to even timing.`,
            'warn',
          );
          steps[1].status = 'done';
          steps[1].progress = 100;
          steps[1].message = 'Using even timing';
          usedFallback = true;
          await updateProject({ pipelineSteps: [...steps] });
        }
      }
      if (!usedFallback) {
        steps[1].status = 'done';
        steps[1].progress = 100;
        steps[1].message = `${transcript.length} words`;
      }
      project.transcript = transcript;
      await updateProject({ pipelineSteps: [...steps], transcript });
      if (!usedFallback) {
        addLog(`Transcribed: ${transcript.length} words across ${audioBlobs.length} part(s)`);
        // Log first 10 and last 10 words with timestamps
        addLog('First 10 words:');
        for (let i = 0; i < Math.min(10, transcript.length); i++) {
          const w = transcript[i];
          addLog(`  [${w.start.toFixed(2)}-${w.end.toFixed(2)}] "${w.word}"`);
        }
        addLog('Last 10 words:');
        for (let i = Math.max(0, transcript.length - 10); i < transcript.length; i++) {
          const w = transcript[i];
          addLog(`  [${w.start.toFixed(2)}-${w.end.toFixed(2)}] "${w.word}"`);
        }
        // Verify last word end ≈ audio duration
        if (transcript.length > 0) {
          const lastEnd = transcript[transcript.length - 1].end;
          const gap = audioDuration - lastEnd;
          if (gap > 2) {
            addLog(`WARNING: Transcription stopped early — last word ends at ${lastEnd.toFixed(2)}s but audio is ${audioDuration.toFixed(2)}s (gap ${gap.toFixed(2)}s)`, 'warn');
          } else {
            addLog(`Transcription covers full audio (last word ends at ${lastEnd.toFixed(2)}s, audio ${audioDuration.toFixed(2)}s)`);
          }
        }
      }

      // Step 3: Align segments
      steps[2].status = 'running';
      steps[2].message = 'Aligning segments to transcript...';
      await updateProject({ pipelineSteps: [...steps] });
      addLog('Aligning segments...');

      if (project.segments.length > 0) {
        let updatedSegments: Segment[];
        if (transcript.length === 0) {
          // Fallback: proportional distribution by text length
          addLog('Using proportional timing (no transcript available)');
          const totalChars = project.segments.reduce((sum, s) => sum + Math.max(s.text.length, 1), 0);
          let elapsed = 0;
          updatedSegments = project.segments.map((seg, i) => {
            const ratio = Math.max(seg.text.length, 1) / totalChars;
            const dur = audioDuration * ratio;
            const start = i === 0 ? 0 : elapsed;
            const end = i === project.segments.length - 1 ? audioDuration : start + dur;
            elapsed = end;
            return {
              ...seg,
              startTime: start,
              endTime: end,
              confidence: 0,
              lowConfidence: true,
            };
          });
          steps[2].message = `${updatedSegments.length} segments (proportional)`;
        } else {
          // Detect pauses in the real audio so segment starts can snap to the
          // moment speech resumes (fixes images landing on a later pause).
          const silences = detectSilences(audioBuffer);
          addLog(`Detected ${silences.length} pauses for boundary snapping`);
          const alignments = alignAllSegments(
            project.segments.map((s) => ({ text: s.text })),
            transcript,
            audioDuration,
            silences,
          );
          updatedSegments = project.segments.map((seg, i) => ({
            ...seg,
            startTime: alignments[i].startTime,
            endTime: alignments[i].endTime,
            confidence: alignments[i].confidence,
            lowConfidence: alignments[i].lowConfidence,
          }));

          // ── Offset verification table (whisper start vs snapped start) ──
          const offsetDeltas: number[] = [];
          addLog('Seg | first words              | whisper |  start  |  delta | conf');
          for (let i = 0; i < alignments.length; i++) {
            const a = alignments[i];
            const delta = a.startTime - a.whisperFirstWordStart;
            offsetDeltas.push(delta);
            const words = project.segments[i].text.trim().split(/\s+/).slice(0, 4).join(' ').slice(0, 24).padEnd(24);
            addLog(
              `${String(i + 1).padStart(3)} | ${words} | ${a.whisperFirstWordStart.toFixed(2).padStart(7)} | ` +
              `${a.startTime.toFixed(2).padStart(7)} | ${delta.toFixed(2).padStart(6)} | ${a.confidence.toFixed(2)}`,
              Math.abs(delta) > 1 ? 'warn' : undefined,
            );
          }
          const sorted = [...offsetDeltas].sort((x, y) => x - y);
          const median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
          addLog('=== GLOBAL OFFSET CHECK ===');
          addLog(`median(start - whisperStart) = ${median.toFixed(2)}s | min ${Math.min(...offsetDeltas).toFixed(2)}s | max ${Math.max(...offsetDeltas).toFixed(2)}s`,
            Math.abs(median) > 2 ? 'warn' : undefined);
          // Whisper-vs-audio offset check: where does speech actually begin in the
          // audio (first silence ends) vs where Whisper puts its first word? A big
          // gap means the transcript timestamps themselves are shifted.
          const leadSilence = silences.find((s) => s.start < 0.3);
          const speechOnset = leadSilence ? leadSilence.end : 0;
          const whisperFirst = transcript[0]?.start ?? 0;
          addLog(`audio speech begins ≈ ${speechOnset.toFixed(2)}s | whisper first word at ${whisperFirst.toFixed(2)}s | gap ${(whisperFirst - speechOnset).toFixed(2)}s`,
            Math.abs(whisperFirst - speechOnset) > 2 ? 'warn' : undefined);
          if (whisperFirst - speechOnset > 2) {
            addLog('WARNING: Whisper timestamps look shifted vs the audio — the offset is in the transcript, not the alignment.', 'warn');
          }
          if (Math.abs(median) > 2) {
            addLog(`WARNING: systematic ${median.toFixed(2)}s offset detected — corrected in alignment.`, 'warn');
          }
          // Per-segment debug for segment 1 and segment 10
          for (const dbg of [0, 9]) {
            if (dbg >= alignments.length) continue;
            const a = alignments[dbg];
            addLog(`--- SEGMENT ${dbg + 1} DEBUG ---`);
            addLog(`  expected first words: "${project.segments[dbg].text.trim().split(/\s+/).slice(0, 5).join(' ')}"`);
            addLog(`  matched whisper word: "${a.matchedFirstWord}"  raw start ${a.whisperFirstWordStart.toFixed(2)}s`);
            addLog(`  snapped start ${a.snappedStart.toFixed(2)}s → final start ${a.startTime.toFixed(2)}s (delta ${(a.startTime - a.whisperFirstWordStart).toFixed(2)}s)`);
          }
          steps[2].message = `${updatedSegments.length} segments aligned`;
        }

        // Apply the user's manual image-timing offset: shift every segment
        // earlier by imageOffsetSec (fixes "images change late"). Uniform shift
        // keeps contiguity (end[i] == start[i+1]); first stays at 0 and last
        // ends at the audio end.
        const imageOffset = settings?.imageOffsetSec || 0;
        if (imageOffset !== 0) {
          updatedSegments = updatedSegments.map((seg) => {
            const start = Math.max(0, Math.min(seg.startTime - imageOffset, audioDuration));
            let end = Math.max(start, Math.min(seg.endTime - imageOffset, audioDuration));
            if (end <= start) end = Math.min(start + 0.5, audioDuration);
            return { ...seg, startTime: start, endTime: end };
          });
          if (updatedSegments.length > 0) {
            updatedSegments[0] = { ...updatedSegments[0], startTime: 0 };
            const last = updatedSegments.length - 1;
            updatedSegments[last] = { ...updatedSegments[last], endTime: audioDuration };
          }
          addLog(`Applied image timing offset of ${imageOffset}s (images shifted ${imageOffset > 0 ? 'earlier' : 'later'}).`);
        }

        project.segments = updatedSegments;
        steps[2].status = 'done';
        steps[2].progress = 100;
        await updateProject({ pipelineSteps: [...steps], segments: updatedSegments });
        addLog(`Aligned ${updatedSegments.length} segments`);
      } else {
        steps[2].status = 'done';
        steps[2].progress = 100;
        steps[2].message = 'No segments to align';
        await updateProject({ pipelineSteps: [...steps] });
      }

      // Step 4: Scan media folders
      steps[3].status = 'running';
      steps[3].message = 'Scanning folders...';
      await updateProject({ pipelineSteps: [...steps] });
      addLog('Scanning media folders...');

      const mediaItems = await scanMediaFolders(project);
      steps[3].status = 'done';
      steps[3].progress = 100;
      steps[3].message = `${mediaItems.length} media files`;
      addLog(`Found ${mediaItems.length} media files`);

      // Match media to segments
      const segMediaMap = new Map<number, MediaItem[]>();
      for (const item of mediaItems) {
        const arr = segMediaMap.get(item.segment) || [];
        arr.push(item);
        segMediaMap.set(item.segment, arr);
      }
      const updatedSegments = project.segments.map((seg) => {
        const matched = (segMediaMap.get(seg.index) || []).sort(naturalSort);
        const hasVideo = matched.some((m) => m.kind === 'video');
        const hasImages = matched.some((m) => m.kind === 'image');
        return {
          ...seg,
          matchedMedia: matched,
          hasVideo,
          hasImages,
          hasMedia: matched.length > 0,
        };
      });
      project.segments = updatedSegments;
      await updateProject({ pipelineSteps: [...steps], segments: updatedSegments });

      // Step 5: Build timeline
      steps[4].status = 'running';
      steps[4].message = 'Building timeline...';
      await updateProject({ pipelineSteps: [...steps] });
      addLog('Building timeline...');

      const clips = buildTimeline(updatedSegments);
      project.clips = clips;
      steps[4].status = 'done';
      steps[4].progress = 100;
      steps[4].message = `${clips.length} clips`;
      await updateProject({ pipelineSteps: [...steps], clips });
      addLog(`Built timeline: ${clips.length} clips`);

      // Verification table: per-segment audio vs images duration
      addLog('=== SEGMENT VERIFICATION TABLE ===');
      addLog(`Seg# | Audio Start | Audio End | Spoken Dur | Images Dur | Status`);
      let allMatch = true;
      for (const seg of updatedSegments) {
        const segClips = clips.filter((c) => c.segmentIndex === seg.index);
        const imagesDur = segClips.reduce((sum, c) => sum + c.duration, 0);
        const spokenDur = seg.endTime - seg.startTime;
        const match = Math.abs(imagesDur - spokenDur) < 0.01;
        if (!match) allMatch = false;
        addLog(
          `${seg.index} | ${seg.startTime.toFixed(3)} | ${seg.endTime.toFixed(3)} | ${spokenDur.toFixed(3)}s | ${imagesDur.toFixed(3)}s | ${match ? 'MATCH' : 'MISMATCH'}`,
          match ? undefined : 'warn',
        );
      }
      addLog(allMatch ? 'All segments MATCH.' : 'Some segments MISMATCH!', allMatch ? undefined : 'warn');
      addLog('=== END VERIFICATION ===');

      // Step 6: Ready
      steps[5].status = 'done';
      steps[5].progress = 100;
      steps[5].message = 'All ready';
      await updateProject({ pipelineSteps: [...steps], processed: true });
      addLog('Pipeline complete!');
      setWhisperModelProgress(0);
    } catch (err: any) {
      addLog(`Pipeline error: ${err.message}`, 'error');
      const failedStep = steps.find((s) => s.status === 'running');
      if (failedStep) {
        failedStep.status = 'error';
        failedStep.message = err.message;
        await updateProject({ pipelineSteps: [...steps] });
      }
    }
  }, [currentProject, updateProject, addLog, resolveAllAudioBlobs, scanMediaFolders, settings]);

  // ─── Reconnect folders (native mode) ─────────────────────
  const reconnectFolders = useCallback(async () => {
    if (!currentProject || currentProject.folders.mode !== 'native') return;
    const folders = currentProject.folders;
    let reconnected = true;

    if (folders.imagesHandleId) {
      const handle = await getHandle(folders.imagesHandleId) as FileSystemDirectoryHandle | undefined;
      if (handle && !(await verifyPermission(handle))) reconnected = false;
    }
    if (folders.videosHandleId) {
      const handle = await getHandle(folders.videosHandleId) as FileSystemDirectoryHandle | undefined;
      if (handle && !(await verifyPermission(handle))) reconnected = false;
    }
    for (const part of folders.audioParts) {
      if (part.handleId) {
        const handle = await getHandle(part.handleId) as FileSystemFileHandle | undefined;
        if (handle && !(await verifyPermission(handle))) reconnected = false;
      }
    }

    if (reconnected) addLog('Folders reconnected successfully');
    else addLog('Some folders could not be reconnected', 'warn');
  }, [currentProject, addLog]);

  // ─── Export ──────────────────────────────────────────────
  const collectMediaBlobs = useCallback(async (project: Project): Promise<Map<string, Blob>> => {
    const blobs = new Map<string, Blob>();

    // Audio — include ALL parts (not just the first)
    const audioBlobs = await resolveAllAudioBlobs(project);
    for (let i = 0; i < audioBlobs.length && i < project.folders.audioParts.length; i++) {
      blobs.set(project.folders.audioParts[i].id, audioBlobs[i]);
    }

    // Media
    if (project.folders.mode === 'native') {
      const allMedia = new Map<string, MediaItem>();
      for (const seg of project.segments) {
        for (const m of seg.matchedMedia) {
          allMedia.set(m.id, m);
        }
      }
      for (const [id, media] of allMedia) {
        if (media.blobId) {
          const b = await getBlob(media.blobId);
          if (b) blobs.set(id, b);
          continue;
        }
        if (media.handlePath) {
          const folderId = media.folder === 'videos' ? project.folders.videosHandleId : media.folder === 'images' ? project.folders.imagesHandleId
            : media.kind === 'video' ? project.folders.videosHandleId : project.folders.imagesHandleId;
          if (folderId) {
            const dirHandle = await getHandle(folderId) as FileSystemDirectoryHandle | undefined;
            if (dirHandle && await verifyPermission(dirHandle)) {
              try { blobs.set(id, await fileFromDir(dirHandle, media.handlePath)); } catch { /* moved/deleted */ }
            }
          }
        }
      }
    } else {
      // fallback — blobs stored in db
      const seenBlobIds = new Set<string>();
      for (const seg of project.segments) {
        for (const m of seg.matchedMedia) {
          if (m.blobId && !seenBlobIds.has(m.blobId)) {
            seenBlobIds.add(m.blobId);
            const blob = await getBlob(m.blobId);
            if (blob) blobs.set(m.id, blob);
          }
        }
      }
    }

    return blobs;
  }, [resolveAllAudioBlobs]);

  const exportDraft = useCallback(async (draftsRoot: string, template: CapCutTemplate | null): Promise<{ blob: Blob; report: ValidationReport; draftMeta: any }> => {
    if (!currentProject) throw new Error('No project open');
    if (!template) throw new Error('No template imported. Import a CapCut template draft first.');
    const blobs = await collectMediaBlobs(currentProject);
    const result = await exportCapCutDraft(currentProject, blobs, {
      projectName: currentProject.name,
      draftsRoot,
      template,
    });
    addLog(`Export complete. Validator: ${result.report.passed ? 'PASS' : 'FAIL'} (${result.report.checks.filter(c => c.pass).length}/${result.report.checks.length} checks)`);
    for (const check of result.report.checks) {
      addLog(`  ${check.pass ? 'PASS' : 'FAIL'} — ${check.name}: ${check.detail}`);
    }
    addLog(`draft_fold_path: ${result.draftMeta.draft_fold_path}`);
    addLog(`draft_root_path: ${result.draftMeta.draft_root_path}`);
    return result;
  }, [currentProject, collectMediaBlobs, addLog]);

  const exportFallback = useCallback(async (): Promise<Blob> => {
    if (!currentProject) throw new Error('No project open');
    const blobs = await collectMediaBlobs(currentProject);
    return exportSrtCsv(currentProject, blobs);
  }, [currentProject, collectMediaBlobs]);

  const simulateTestExport = useCallback(async (draftsRoot: string): Promise<void> => {
    if (!currentProject) throw new Error('No project open');
    addLog('=== TEST SIMULATION START ===');
    addLog(`Project: ${currentProject.name}, clips: ${currentProject.clips.length}, duration: ${currentProject.audioDuration}s`);
    try {
      const blobs = await collectMediaBlobs(currentProject);
      const result = await simulateExportWithMockTemplate(currentProject, blobs, draftsRoot);
      addLog(`Validator: ${result.report.passed ? 'PASS' : 'FAIL'} (${result.report.checks.filter(c => c.pass).length}/${result.report.checks.length} checks)`);
      for (const check of result.report.checks) {
        addLog(`  ${check.pass ? 'PASS' : 'FAIL'} — ${check.name}: ${check.detail}`);
      }
      addLog(`First video material field count: ${result.firstVideoFieldCount}`);
      addLog(`First segment field count: ${result.firstSegmentFieldCount}`);
      addLog(`First segment extra_material_refs count: ${result.firstSegmentRefCount}`);
      addLog(`draft_fold_path: ${result.draftFoldPath}`);
      addLog(`draft_root_path: ${result.draftRootPath}`);
    } catch (e: any) {
      addLog(`Test simulation error: ${e.message}`, 'error');
    }
    addLog('=== TEST SIMULATION END ===');
  }, [currentProject, collectMediaBlobs, addLog]);

  // ─── Animations ──────────────────────────────────────────
  // Animation config is keyed by media id (stable across "fix late images"
  // retimes, which reuse the same MediaItem objects). Assigning animations
  // never rebuilds the timeline, so the audio↔image matching is untouched.
  const setClipAnimation = useCallback(async (mediaId: string, slot: AnimCategory, anim: ClipAnim | null) => {
    setCurrentProject((prev) => {
      if (!prev) return prev;
      const map: Record<string, ClipAnimationConfig> = { ...(prev.clipAnimations || {}) };
      const cfg: ClipAnimationConfig = { ...(map[mediaId] || {}) };
      if (anim) {
        cfg[slot] = anim;
        // A combo animation replaces in+out; picking in/out clears any combo.
        if (slot === 'combo') { delete cfg.in; delete cfg.out; }
        else delete cfg.combo;
      } else {
        delete cfg[slot];
      }
      if (!cfg.in && !cfg.out && !cfg.combo) delete map[mediaId];
      else map[mediaId] = cfg;
      const next = { ...prev, clipAnimations: map, updatedAt: Date.now() };
      persist(next);
      return next;
    });
  }, [persist]);

  const applyAnimation = useCallback(async (slot: AnimCategory, anim: ClipAnim, mediaIds?: string[]) => {
    setCurrentProject((prev) => {
      if (!prev) return prev;
      // Default target: every image clip. (Videos can be targeted explicitly.)
      const targets = mediaIds && mediaIds.length > 0
        ? mediaIds
        : Array.from(new Set(prev.clips.filter((c) => c.isImage).map((c) => c.media.id)));
      const map: Record<string, ClipAnimationConfig> = { ...(prev.clipAnimations || {}) };
      const speed = anim.speed ?? settings?.animationSpeeds?.[anim.animId] ?? 1;
      for (const id of targets) {
        const cfg: ClipAnimationConfig = { ...(map[id] || {}) };
        cfg[slot] = { ...anim, speed };
        if (slot === 'combo') { delete cfg.in; delete cfg.out; }
        else delete cfg.combo;
        map[id] = cfg;
      }
      const next = { ...prev, clipAnimations: map, updatedAt: Date.now() };
      persist(next);
      return next;
    });
    addLog(`Applied ${slot} animation "${anim.animId}" to ${mediaIds?.length ? mediaIds.length + ' selected' : 'all'} image(s).`);
  }, [persist, addLog, settings]);

  const clearClipAnimations = useCallback(async (mediaId: string) => {
    setCurrentProject((prev) => {
      if (!prev) return prev;
      const map = { ...(prev.clipAnimations || {}) };
      delete map[mediaId];
      const next = { ...prev, clipAnimations: map, updatedAt: Date.now() };
      persist(next);
      return next;
    });
  }, [persist]);

  const clearAllAnimations = useCallback(async () => {
    await updateProject({ clipAnimations: {} });
    addLog('Cleared all animations.');
  }, [updateProject, addLog]);

  // Apply an ORDERED list of animations across the target images, cycling
  // through the list in timeline order — e.g. [A,B,C] → img1=A, img2=B,
  // img3=C, img4=A … This is the "sequence-wise multiple animations" flow.
  const applyAnimationSequence = useCallback(async (items: { slot: AnimCategory; anim: ClipAnim }[], mediaIds?: string[]) => {
    if (items.length === 0) return;
    setCurrentProject((prev) => {
      if (!prev) return prev;
      // Ordered, de-duplicated list of target media ids (timeline order).
      const order: string[] = [];
      const seen = new Set<string>();
      const wanted = mediaIds && mediaIds.length > 0 ? new Set(mediaIds) : null;
      for (const c of prev.clips) {
        if (!c.isImage || seen.has(c.media.id)) continue;
        if (wanted && !wanted.has(c.media.id)) continue;
        seen.add(c.media.id);
        order.push(c.media.id);
      }
      const map: Record<string, ClipAnimationConfig> = { ...(prev.clipAnimations || {}) };
      order.forEach((id, i) => {
        const { slot, anim } = items[i % items.length];
        const speed = anim.speed ?? settings?.animationSpeeds?.[anim.animId] ?? 1;
        const cfg: ClipAnimationConfig = { ...(map[id] || {}) };
        cfg[slot] = { ...anim, speed };
        if (slot === 'combo') { delete cfg.in; delete cfg.out; }
        else delete cfg.combo;
        map[id] = cfg;
      });
      const next = { ...prev, clipAnimations: map, updatedAt: Date.now() };
      persist(next);
      return next;
    });
    addLog(`Applied a sequence of ${items.length} animation(s) across ${mediaIds?.length ? mediaIds.length + ' selected' : 'all'} image(s).`);
  }, [persist, addLog, settings]);

  // Give each target image a RANDOM animation from the slot's catalog.
  const applyRandomAnimation = useCallback(async (slot: AnimCategory, base: { duration: number; fullDuration: boolean }, mediaIds?: string[], pool?: string[]) => {
    const all = catalogFor(slot);
    const catalog = pool && pool.length ? all.filter((a) => pool.includes(a.id)) : all;
    if (catalog.length === 0) return;
    setCurrentProject((prev) => {
      if (!prev) return prev;
      // Timeline order, so "never the same move twice in a row" is about what
      // the viewer actually sees back to back.
      const wanted = mediaIds && mediaIds.length > 0 ? new Set(mediaIds) : null;
      const targets: string[] = [];
      const seen = new Set<string>();
      for (const c of prev.clips) {
        if (seen.has(c.media.id)) continue;
        if (wanted ? !wanted.has(c.media.id) : !c.isImage) continue;
        seen.add(c.media.id);
        targets.push(c.media.id);
      }
      const map: Record<string, ClipAnimationConfig> = { ...(prev.clipAnimations || {}) };
      let last = '';
      for (const id of targets) {
        const choices = catalog.length > 1 ? catalog.filter((a) => a.id !== last) : catalog;
        const pick = choices[Math.floor(Math.random() * choices.length)];
        last = pick.id;
        const speed = settings?.animationSpeeds?.[pick.id] ?? 1;
        const cfg: ClipAnimationConfig = { ...(map[id] || {}) };
        cfg[slot] = { animId: pick.id, duration: base.duration, fullDuration: base.fullDuration, speed };
        if (slot === 'combo') { delete cfg.in; delete cfg.out; }
        else delete cfg.combo;
        map[id] = cfg;
      }
      const next = { ...prev, clipAnimations: map, updatedAt: Date.now() };
      persist(next);
      return next;
    });
    addLog(`Applied random ${slot} animations to ${mediaIds?.length ? mediaIds.length + ' selected' : 'all'} image(s).`);
  }, [persist, addLog, settings]);

  // Remember an animation's speed globally so it carries into new projects.
  const setAnimationSpeed = useCallback(async (animId: string, speed: number) => {
    const base = settings || { draftsRootPath: '', username: '' };
    const next = { ...base, animationSpeeds: { ...(base.animationSpeeds || {}), [animId]: speed } };
    await setSetting('appSettings', next);
    setSettings(next);
  }, [settings]);

  // Per-image speed: multiply the speed of every animation slot on this image.
  const adjustClipSpeed = useCallback(async (mediaId: string, factor: number) => {
    setCurrentProject((prev) => {
      if (!prev) return prev;
      const map = { ...(prev.clipAnimations || {}) };
      const cfg = map[mediaId];
      if (!cfg) return prev;
      const clampSpeed = (s: number) => Math.max(0.1, Math.min(5, s));
      const scaled = (a?: ClipAnim) => a ? { ...a, speed: clampSpeed((a.speed || 1) * factor) } : a;
      map[mediaId] = { in: scaled(cfg.in), out: scaled(cfg.out), combo: scaled(cfg.combo) };
      const next = { ...prev, clipAnimations: map, updatedAt: Date.now() };
      persist(next);
      return next;
    });
  }, [persist]);

  const resetClipSpeed = useCallback(async (mediaId: string) => {
    setCurrentProject((prev) => {
      if (!prev) return prev;
      const map = { ...(prev.clipAnimations || {}) };
      const cfg = map[mediaId];
      if (!cfg) return prev;
      const reset = (a?: ClipAnim) => a ? { ...a, speed: 1 } : a;
      map[mediaId] = { in: reset(cfg.in), out: reset(cfg.out), combo: reset(cfg.combo) };
      const next = { ...prev, clipAnimations: map, updatedAt: Date.now() };
      persist(next);
      return next;
    });
  }, [persist]);

  const toggleFavoriteAnimation = useCallback(async (animId: string) => {
    const base = settings || { draftsRootPath: '', username: '' };
    const favs = new Set(base.favoriteAnimations || []);
    if (favs.has(animId)) favs.delete(animId); else favs.add(animId);
    const next = { ...base, favoriteAnimations: Array.from(favs) };
    await setSetting('appSettings', next);
    setSettings(next);
  }, [settings]);

  // ─── Transitions ─────────────────────────────────────────
  const setTransition = useCallback(async (mediaId: string, trans: ClipTransition | null) => {
    setCurrentProject((prev) => {
      if (!prev) return prev;
      const map = { ...(prev.transitions || {}) };
      if (trans) map[mediaId] = trans; else delete map[mediaId];
      const next = { ...prev, transitions: map, updatedAt: Date.now() };
      persist(next);
      return next;
    });
  }, [persist]);

  const applyTransition = useCallback(async (trans: ClipTransition, mediaIds?: string[]) => {
    setCurrentProject((prev) => {
      if (!prev) return prev;
      // A transition plays at a clip's start, so skip the very first clip.
      const imageClipIds: string[] = [];
      const seen = new Set<string>();
      prev.clips.forEach((c, idx) => {
        if (idx === 0 || seen.has(c.media.id)) return;
        seen.add(c.media.id);
        imageClipIds.push(c.media.id);
      });
      const targets = mediaIds && mediaIds.length > 0 ? mediaIds.filter((id) => id !== prev.clips[0]?.media.id) : imageClipIds;
      const map = { ...(prev.transitions || {}) };
      for (const id of targets) map[id] = { ...trans };
      const next = { ...prev, transitions: map, updatedAt: Date.now() };
      persist(next);
      return next;
    });
    addLog(`Applied "${trans.transId}" transition to ${mediaIds?.length ? mediaIds.length + ' selected' : 'all'} clip(s).`);
  }, [persist, addLog]);

  const clearAllTransitions = useCallback(async () => {
    await updateProject({ transitions: {} });
    addLog('Cleared all transitions.');
  }, [updateProject, addLog]);

  // Remember a transition's duration globally so it carries into new projects.
  const setTransitionDuration = useCallback(async (transId: string, duration: number) => {
    const base = settings || { draftsRootPath: '', username: '' };
    const next = { ...base, transitionDurations: { ...(base.transitionDurations || {}), [transId]: duration } };
    await setSetting('appSettings', next);
    setSettings(next);
  }, [settings]);

  // ─── Standalone MP4 export ───────────────────────────────
  const exportVideo = useCallback(async (
    settings: VideoExportSettings,
    onProgress: (f: number, m: string) => void,
    signal: CancelSignal,
    nativeSink?: { write: (chunk: Uint8Array, position: number) => Promise<unknown> },
    forceSoftware = false,
    ff?: { filename: string },
  ): Promise<Blob | null | { path: string }> => {
    if (!currentProject) throw new Error('No project open');
    const project = currentProject;
    if (!project.processed || project.clips.length === 0) {
      throw new Error('Run Process first — there is no timeline to render yet.');
    }

    onProgress(0.02, 'Collecting media…');
    const blobs = await collectMediaBlobs(project);

    // Images are NOT decoded up front any more: a moving window loads only the
    // few around the frame being drawn (pre-scaled, colour grade baked in).
    // Template uploads ('blob:…') join the same pool of sources.
    const { w: outW, h: outH } = frameDims(settings.resolution, settings.aspectRatio);
    for (const id of templatePhotoIds(project)) {
      if (blobs.has(id)) continue;
      try {
        if (id.startsWith('blob:')) { const b = await getBlob(id.slice(5)); if (b) blobs.set(id, b); }
      } catch { /* missing upload */ }
    }
    const imageBitmaps = new Map<string, DrawSource>();
    const videoElements = new Map<string, HTMLVideoElement>();
    const tempUrls: string[] = [];
    const seen = new Set<string>();
    for (const clip of project.clips) {
      if (clip.isImage || seen.has(clip.media.id)) continue;
      seen.add(clip.media.id);
      const blob = blobs.get(clip.media.id);
      if (!blob) continue;
      const url = URL.createObjectURL(blob);
      tempUrls.push(url);
      const v = document.createElement('video');
      v.muted = true; v.preload = 'auto'; v.src = url;
      await new Promise<void>((resolve) => {
        v.onloadeddata = () => resolve();
        v.onerror = () => resolve();
        setTimeout(resolve, 3000);
      });
      videoElements.set(clip.media.id, v);
    }

    // Decode all audio parts into a single buffer.
    onProgress(0.1, 'Decoding audio…');
    let audioBuffer: AudioBuffer | null = null;
    try {
      const audioBlobs = await resolveAllAudioBlobs(project);
      if (audioBlobs.length > 0) {
        const decoded = await decodeAudioParts(audioBlobs);
        audioBuffer = decoded.buffer;
      }
    } catch (e: any) {
      addLog(`Audio decode failed, exporting silent video: ${e.message}`, 'warn');
    }

    // v2 compositor (auto motion, grade, templates, captions) + audio mix.
    const comp = composeProject(project, appSettingsRef.current?.captionPresets || []);
    const mix = { ...DEFAULT_AUDIO_MIX, ...(project.audioMix || {}), sfx: { ...DEFAULT_AUDIO_MIX.sfx, ...(project.audioMix?.sfx || {}) } };
    mix.voiceVolume = settings.audioVolume ?? mix.voiceVolume ?? 1;
    let music: AudioBuffer | null = null;
    if (mix.musicBlobId && mix.musicVolume > 0) {
      try {
        const mb = await getBlob(mix.musicBlobId);
        if (mb) { onProgress(0.12, 'Decoding music…'); music = await decodeToRate(mb, audioBuffer?.sampleRate || 48000); }
      } catch (e: any) { addLog(`Music decode failed, exporting without music: ${e.message}`, 'warn'); }
    }
    const duckEnv = duckEnvelope(project.transcript || [], comp.remap, mix.duckStrength, mix.duck && !!music);
    if (!comp.remap.identity) addLog(`Silence remover: ${(project.audioDuration - comp.remap.outDuration).toFixed(1)}s of pauses cut.`);

    // Pictures for frames drawn on this thread (frames showing a video clip, or no workers).
    const win = new SourceWindow(project, blobs, outW, outH, comp.hooks.filterFor);
    const decoder = new SharedDecoder(project, blobs, outW, outH, comp.hooks.filterFor);
    let pool: FramePool | null = null;
    const appS = appSettingsRef.current;
    const encoderPref = forceSoftware || appS?.hwEncoderDropsFrames && (appS?.exportEncoder || 'auto') === 'auto' ? 'software' : (appS?.exportEncoder || 'auto');
    const presets = appSettingsRef.current?.captionPresets || [];
    const mixerFactory = (audioBuffer || music) ? (sampleRate: number, channels: number) => new AudioMixer({
      voice: audioBuffer, sampleRate, channels, mix, remap: comp.remap, music, duckEnv, sfx: comp.sfx,
    }) : undefined;
    const renderCtxFactory = (getSource: (id: string) => DrawSource | null, W: number, H: number) => {
      const rc = buildRenderCtx(project, comp, (id) => win.get(id) || getSource(id), W, H);
      const orig = rc.filterFor;
      if (orig) rc.filterFor = (id, src) => (win.isBaked(id) ? 'none' : orig(id, src));
      return rc;
    };
    // The grade's colour layers per picture (baked into the pictures when the CPU draws).
    const gradeAll = { ...DEFAULT_GRADE, ...(project.grade || {}) };
    const tintOf = (id: string): { preset: GradePresetId; intensity: number } | null => {
      const preset = (gradeAll.perClip?.[id] || gradeAll.preset) as GradePresetId;
      return preset && preset !== 'none' ? { preset, intensity: gradeAll.intensity ?? 1 } : null;
    };
    const hc = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 4;
    // CPU drawing: leave cores for x264 when the CPU also encodes
    const workersFor = (mode: 'gpu' | 'cpu', cpuEncoder: boolean) => mode === 'gpu'
      ? Math.max(1, Math.min(3, hc - 1))
      : cpuEncoder ? Math.max(1, Math.min(4, Math.floor(hc / 2))) : workerCount();
    const startPool = async (mode: 'gpu' | 'cpu', n: number, totalFrames: number, W: number, H: number, fps: number, mask: Uint8Array, output: 'videoframe' | 'i420') => {
      decoder.setTintBake(mode === 'cpu' ? tintOf : null);
      const p = new FramePool(totalFrames, W * H > 2_100_000 ? 4 : 8);
      await p.start(n, { project, presets, decoder, W, H, fps, mask, output, render: mode, tintsBaked: mode === 'cpu' });
      return p;
    };
    /** Frames per second a pool delivers (after a short warm-up), measured for ~2 s. */
    const measure = async (p: FramePool, totalFrames: number, mask: Uint8Array) => {
      let i = 0, got = 0, t0 = 0;
      const limit = Math.min(totalFrames, 240);
      while (i < limit) {
        const f = await p.next(i);
        i++;
        if (f === null) continue;
        got++;
        if (got === 6) t0 = performance.now();
        if (got > 6 && performance.now() - t0 > 2200) break;
      }
      void mask;
      return got > 7 && t0 ? ((got - 6) * 1000) / (performance.now() - t0) : 0;
    };
    const parallel = (output: 'videoframe' | 'i420', cpuEncoder = false) => canRenderInParallel(project) ? async (totalFrames: number, W: number, H: number, fps: number) => {
      try {
        const mask = mainThreadMask(project, totalFrames, fps, (t) => (comp.remap.identity ? t : comp.remap.outToSrc(t)));
        (pool as FramePool | null)?.dispose(); pool = null;
        let mode: 'gpu' | 'cpu' = 'cpu';
        let why = '';
        if (output === 'i420') {
          // Which draws faster on THIS computer: the graphics chip or the CPU cores?
          const key = `${W}x${H}|${cpuEncoder}`;
          const known = renderChoice.get(key);
          const forced = (globalThis as { __acRender?: 'gpu' | 'cpu' }).__acRender; // support / tests
          if (forced) { mode = forced; why = 'forced'; }
          else if (known) { mode = known.mode; why = known.why; }
          else {
            onProgress(0.08, 'Testing the graphics chip and the CPU on your project…');
            const gn = workersFor('gpu', cpuEncoder), cn = workersFor('cpu', cpuEncoder);
            let gpuRate = 0, cpuRate = 0, gpuName = '';
            const gp = await startPool('gpu', gn, totalFrames, W, H, fps, mask, output);
            const usable = !!gp.info?.gpuYuv && gp.info.software === false;
            gpuName = gp.info?.renderer || '';
            if (usable) gpuRate = totalFrames > fps * 45 ? await measure(gp, totalFrames, mask) : 1;
            gp.dispose();
            if (usable && totalFrames > fps * 45) {
              const cp = await startPool('cpu', cn, totalFrames, W, H, fps, mask, output);
              cpuRate = await measure(cp, totalFrames, mask);
              cp.dispose();
            }
            mode = usable && gpuRate >= cpuRate ? 'gpu' : 'cpu';
            why = !usable ? `graphics chip not usable for drawing${gpuName ? ` (${gpuName})` : ''}` : totalFrames <= fps * 45 ? `graphics chip (${gpuName})` : `test: graphics chip ${gpuRate.toFixed(0)} vs CPU ${cpuRate.toFixed(0)} frames/s${gpuName ? ` · ${gpuName}` : ''}`;
            renderChoice.set(key, { mode, why });
          }
        }
        const n = workersFor(mode, cpuEncoder);
        onProgress(0.09, `Starting ${n} render workers (${mode === 'gpu' ? 'graphics chip' : 'CPU'} drawing)…`);
        pool = await startPool(mode, n, totalFrames, W, H, fps, mask, output);
        lastRender = { mode, n, why };
        const onMain = mask.reduce((a, b) => a + b, 0);
        addLog(`Export: drawing on the ${mode === 'gpu' ? 'graphics chip' : 'CPU'} with ${n} worker${n > 1 ? 's' : ''} (${why || 'default'})${onMain ? ` — ${Math.round((onMain / totalFrames) * 100)}% of frames show a video clip and are drawn on the main thread` : ''}.`);
        return pool;
      } catch (e: any) {
        addLog(`Parallel export not available (${e?.message || e}) — using one core.`, 'warn');
        (pool as FramePool | null)?.dispose(); pool = null;
        decoder.setTintBake(null);
        return null;
      }
    } : undefined;
    let lastRender: { mode: 'gpu' | 'cpu'; n: number; why: string } | null = null;

    // ── Desktop app: FFmpeg engine (Quick Sync / NVENC / AMF / x264) ──
    const bridge = nativeBridge as FfmpegBridge | null;
    if (ff && bridge?.ffxAvailable && await bridge.ffxAvailable().catch(() => false)) {
      const pref: FfxPref = forceSoftware ? 'software' : (appS?.exportEncoder || 'auto');
      const avoid: string[] = [];
      try {
        for (let attempt = 0; attempt < 4; attempt++) {
          onProgress(0.01, 'Checking which video encoders this PC has…');
          const pick = await pickFfmpegEncoder(bridge, outW, outH, settings.fps, pref, avoid);
          if (!pick.chosen) {
            addLog(`FFmpeg export: no working encoder (${pick.all.map((e) => `${e.encoder}: ${e.ok ? 'ok' : e.error || 'failed'}`).join('; ')}) — using the built-in encoder.`, 'warn');
            break;
          }
          const enc = pick.chosen;
          addLog(`Export engine: FFmpeg · ${enc.label} (${pick.all.filter((e) => e.ok).map((e) => `${e.encoder} ${e.fps} fps`).join(', ')} in test).`);
          try {
            const res = await exportWithFfmpeg({
              bridge, filename: ff.filename, encoder: enc.encoder, encoderLabel: enc.hw ? enc.label.replace(/ \(.*\)$/, '') : 'x264',
              renderCtxFactory, beforeFrame: (t) => win.ensure(t), frameSourceFactory: parallel('i420', !enc.hw),
              remap: comp.remap, mixerFactory,
              clips: project.clips, audioDuration: project.audioDuration, clipAnimations: project.clipAnimations || {}, transitions: project.transitions || {},
              imageBitmaps: new Map(), videoElements, audioBuffer, settings, onProgress, signal,
            });
            const fpsDone = res.frames / Math.max(0.001, res.seconds);
            const lr = lastRender as { mode: 'gpu' | 'cpu'; n: number; why: string } | null;
            const msg = `speed ${fpsDone.toFixed(0)} frames/s (video ${settings.fps} fps) · ${res.frames} frames in ${Math.floor(res.seconds / 3600) ? `${Math.floor(res.seconds / 3600)} h ` : ''}${Math.floor((res.seconds % 3600) / 60)} min ${Math.round(res.seconds % 60)} s · ${lr ? `${lr.mode === 'gpu' ? 'graphics chip' : 'CPU'} drawing ×${lr.n} (${lr.why})` : '1 core drawing'} · FFmpeg ${enc.label} · every frame encoded`;
            addLog(`Export speed: ${msg}`);
            setLastExportStats({ at: Date.now(), text: msg, fps: fpsDone, encoder: enc.label });
            addLog(`Video export complete: ${settings.resolution} @ ${settings.fps}fps → ${res.path}`);
            tempUrls.forEach((u) => URL.revokeObjectURL(u));
            win.close(); decoder.close(); (pool as FramePool | null)?.dispose();
            return { path: res.path };
          } catch (e: any) {
            if (/^FFMPEG_FAILED/.test(e?.message || '') && enc.encoder !== 'libx264') {
              addLog(`${enc.label} failed (${e.message.replace('FFMPEG_FAILED: ', '').slice(0, 200)}) — trying the next encoder.`, 'warn');
              avoid.push(enc.encoder);
              continue;
            }
            throw e;
          }
        }
      } catch (e: any) {
        tempUrls.forEach((u) => URL.revokeObjectURL(u));
        win.close(); decoder.close(); (pool as FramePool | null)?.dispose();
        throw e;
      }
    }

    try {
      const blob = await renderVideoToMp4({
        renderCtxFactory,
        beforeFrame: (t) => win.ensure(t),
        // Draw frames on several CPU cores at once (frames showing a video clip are drawn here).
        frameSourceFactory: parallel('videoframe'),
        encoderPref,
        encoderReason: forceSoftware || appS?.hwEncoderDropsFrames ? "your graphics chip's encoder dropped frames, so every frame now goes through the software encoder" : undefined,
        onStats: (st) => {
          const msg = `${st.fps.toFixed(0)} frames/s · ${st.frames} frames in ${Math.floor(st.seconds / 60)} min ${Math.round(st.seconds % 60)} s · ${st.parallel ? `${workerCount()} CPU cores drawing` : '1 core drawing'} · ${st.encoder} H.264 encoder (${st.note}) · ${st.outFrames}/${st.frames} frames written`;
          addLog(`Export speed: ${msg}`);
          setLastExportStats({ at: Date.now(), text: msg, fps: st.fps, encoder: st.encoder });
        },
        remap: comp.remap,
        mixerFactory,
        clips: project.clips,
        audioDuration: project.audioDuration,
        clipAnimations: project.clipAnimations || {},
        transitions: project.transitions || {},
        imageBitmaps,
        videoElements,
        audioBuffer,
        settings,
        onProgress,
        signal,
        nativeSink,
      });
      addLog(`Video export complete: ${settings.resolution} @ ${settings.fps}fps${blob ? `, ${(blob.size / 1_048_576).toFixed(1)} MB` : ' (streamed to disk)'}`);
      return blob;
    } finally {
      tempUrls.forEach((u) => URL.revokeObjectURL(u));
      win.close();
      decoder.close();
      (pool as FramePool | null)?.dispose();
    }
  }, [currentProject, collectMediaBlobs, resolveAllAudioBlobs, addLog, nativeBridge]);


  // Lifted export runner: lives in the store so it keeps running when the user
  // switches editor tabs, and drives a global progress overlay.
  const cancelVideoExport = useCallback(() => {
    exportCancelRef.current.cancelled = true;
  }, []);

  const exportOne = useCallback(async (settings: VideoExportSettings, job?: { index: number; total: number }): Promise<boolean> => {
    if (!currentProject) return false;
    const safeName = currentProject.name.replace(/[^a-zA-Z0-9 _-]/g, '').trim() || 'video';
    const ratioTag = job ? `_${settings.aspectRatio.replace(':', 'x')}` : '';
    const filename = `${safeName}_${settings.resolution}_${settings.fps}fps${ratioTag}.mp4`;
    const prefix = job ? `(${job.index + 1}/${job.total}) ${settings.aspectRatio} — ` : '';
    if (!job || job.index === 0) exportCancelRef.current = { cancelled: false };
    const live = (f: number, m: string) => exportLive.set(f, prefix + m);
    exportLive.set(0, prefix + 'Starting…');

    // Desktop app with FFmpeg: the fastest engine, writes the MP4 itself.
    if (nativeBridge?.ffxAvailable && await nativeBridge.ffxAvailable().catch(() => false)) {
      setVideoExportState({ active: true, progress: 0, message: 'Starting…' });
      try {
        const r = await exportVideo(settings, live, exportCancelRef.current, undefined, false, { filename });
        if (r && 'path' in r) {
          setLastExportPath(r.path);
          const more = job && job.index < job.total - 1;
          setVideoExportState({ active: !!more, progress: 1, message: `${prefix}Saved to ${r.path}`, done: !more });
          if (!more) setTimeout(() => setVideoExportState((st) => (st && st.done ? null : st)), 10000);
          return true;
        }
        // no working FFmpeg encoder: continue below with the built-in encoder
      } catch (e: any) {
        if (e.message === 'Export cancelled') { setVideoExportState(null); return false; }
        addLog(`Video export failed: ${e.message}`, 'error');
        setVideoExportState({ active: false, progress: 0, message: '', error: /enospc|no space|disk( is)? full/i.test(e.message || '') ? 'Your disk is full — free space or pick another drive (Save to → Change…), then export again.' : e.message });
        setTimeout(() => setVideoExportState((st) => (st && st.error ? null : st)), 12000);
        return false;
      }
    }

    // Prefer streaming straight to disk (desktop app) — no giant Blob in RAM,
    // and a disk-full error surfaces cleanly. Falls back to a download.
    const canStream = !!(nativeBridge && nativeBridge.exportStreamOpen);
    let sink: { write: (chunk: Uint8Array, position: number) => Promise<unknown> } | undefined;
    let savePath: string | null = null;
    if (canStream) {
      try {
        savePath = await nativeBridge.exportStreamOpen(filename);
        sink = { write: (chunk: Uint8Array, position: number) => nativeBridge.exportStreamWrite(chunk, position) };
      } catch (e: any) {
        addLog(`Could not open the export file: ${e.message}`, 'warn');
        sink = undefined;
      }
    }

    setVideoExportState({ active: true, progress: 0, message: 'Starting…' });
    const diskFullMsg = (m: string) => /enospc|no space|disk( is)? full/i.test(m || '')
      ? 'Your disk is full — free space or pick another drive (Save to → Change…), then export again.'
      : m;
    try {
      let blob: Blob | null;
      try {
        blob = await exportVideo(settings, live, exportCancelRef.current, sink) as Blob | null;
      } catch (e: any) {
        if (!/^ENCODER_DROPPED_FRAMES/.test(e?.message || '')) throw e;
        // The graphics chip's encoder skipped frames (stuttering video). Start
        // again with the software encoder and remember this for next time.
        addLog(`${e.message.replace('ENCODER_DROPPED_FRAMES: ', '')} — exporting again with the software encoder (every frame kept). Future exports use it automatically.`, 'warn');
        {
          const next = { ...(appSettingsRef.current || { draftsRootPath: '', username: '' }), hwEncoderDropsFrames: true };
          await setSetting('appSettings', next); appSettingsRef.current = next; setSettings(next);
        }
        if (sink) {
          try { await nativeBridge.exportStreamAbort(); } catch { /* ignore */ }
          savePath = await nativeBridge.exportStreamOpen(filename);
        }
        setVideoExportState({ active: true, progress: 0, message: prefix + 'Restarting with the software encoder…' });
        blob = await exportVideo(settings, live, exportCancelRef.current, sink, true) as Blob | null;
      }

      if (sink) {
        savePath = (await nativeBridge.exportStreamClose()) || savePath;
        if (savePath) setLastExportPath(savePath);
        const more = job && job.index < job.total - 1;
        setVideoExportState({ active: !!more, progress: 1, message: `${prefix}Saved to ${savePath || 'your export folder'}`, done: !more });
        if (!more) setTimeout(() => setVideoExportState((s) => (s && s.done ? null : s)), 10000);
      } else if (blob) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        if (nativeExport) {
          setVideoExportState({ active: true, progress: 1, message: 'Saving to disk…' });
          setTimeout(() => URL.revokeObjectURL(url), 120000);
        } else {
          setTimeout(() => URL.revokeObjectURL(url), 60000); // let the browser finish reading it
          const more = job && job.index < job.total - 1;
          setVideoExportState({ active: !!more, progress: 1, message: `${prefix}Saved to your Downloads folder`, done: !more });
          setTimeout(() => setVideoExportState((s) => (s && s.done ? null : s)), 8000);
        }
      }
    } catch (e: any) {
      if (sink) { try { await nativeBridge.exportStreamAbort(); } catch { /* ignore */ } }
      if (e.message === 'Export cancelled') {
        setVideoExportState(null);
      } else {
        addLog(`Video export failed: ${e.message}`, 'error');
        setVideoExportState({ active: false, progress: 0, message: '', error: diskFullMsg(e.message) });
        setTimeout(() => setVideoExportState((s) => (s && s.error ? null : s)), 12000);
      }
      return false;
    }
    return true;
  }, [currentProject, exportVideo, addLog, nativeBridge, nativeExport]);

  const startVideoExport = useCallback(async (settings: VideoExportSettings) => {
    if (!currentProject || videoExportState?.active) return;
    await updateProject({ videoExport: settings });
    await exportOne(settings);
  }, [currentProject, videoExportState, updateProject, exportOne]);

  /** Auto-reframe batch: one job per aspect ratio, captions/templates re-laid out per frame size. */
  const startMultiExport = useCallback(async (settings: VideoExportSettings, ratios: AspectRatio[]) => {
    if (!currentProject || videoExportState?.active || ratios.length === 0) return;
    await updateProject({ videoExport: settings });
    if (ratios.length === 1) { await exportOne({ ...settings, aspectRatio: ratios[0] }); return; }
    for (let i = 0; i < ratios.length; i++) {
      const ok = await exportOne({ ...settings, aspectRatio: ratios[i] }, { index: i, total: ratios.length });
      if (!ok || exportCancelRef.current.cancelled) break;
    }
  }, [currentProject, videoExportState, updateProject, exportOne]);

  const pickVideoExportFolder = useCallback(async () => {
    if (!nativeBridge?.pickExportDir) return;
    const dir = await nativeBridge.pickExportDir();
    if (dir) {
      setVideoExportFolder(dir);
      const base = settings || { draftsRootPath: '', username: '' };
      const next = { ...base, exportFolder: dir };
      await setSetting('appSettings', next);
      setSettings(next);
      addLog(`Export folder set to: ${dir}`);
    }
  }, [nativeBridge, settings, addLog]);

  const revealLastExport = useCallback(() => {
    if (nativeBridge?.revealPath && lastExportPath) nativeBridge.revealPath(lastExportPath);
  }, [nativeBridge, lastExportPath]);

  // Desktop app: learn where exported videos are saved, and hear when one lands
  // (or fails — e.g. the disk is full), so the overlay reports the real result.
  useEffect(() => {
    if (!nativeBridge) return;
    nativeBridge.onExportSaved?.((p: string) => {
      setLastExportPath(p);
      setVideoExportState({ active: false, progress: 1, message: `Saved to ${p}`, done: true });
      setTimeout(() => setVideoExportState((s) => (s && s.done ? null : s)), 10000);
    });
    nativeBridge.onExportSaveFailed?.((reason: string) => {
      setVideoExportState({ active: false, progress: 0, message: '', error: `Could not save the video (${reason}). Your disk may be full — free space or pick another folder/drive, then export again.` });
    });
  }, [nativeBridge]);
  useEffect(() => {
    if (!nativeBridge?.getExportDir) return;
    (async () => {
      if (settings?.exportFolder && nativeBridge.setExportDir) {
        await nativeBridge.setExportDir(settings.exportFolder);
        setVideoExportFolder(settings.exportFolder);
      } else {
        try { setVideoExportFolder(await nativeBridge.getExportDir()); } catch { /* ignore */ }
      }
    })();
  }, [nativeBridge, settings?.exportFolder]);

  const loadTemplates = useCallback(async () => {
    const tpls = await getAllTemplates();
    setTemplates(tpls);
  }, []);

  const importTemplate = useCallback(async (): Promise<CapCutTemplate | null> => {
    try {
      const result = await pickFolder();
      let files: File[] = [];
      if (result.mode === 'native' && result.handle) {
        // Native: iterate directory
        for await (const entry of (result.handle as any).values()) {
          if (entry.kind === 'file') {
            const file = await entry.getFile();
            files.push(file);
          }
        }
      } else if (result.files) {
        files = result.files;
      }
      if (files.length === 0) return null;

      // Filter to relevant files
      const relevantFiles = files.filter(f =>
        f.name === 'draft_content.json' ||
        f.name === 'draft_meta_info.json' ||
        f.name === 'draft_settings' ||
        f.name === 'draft_virtual_store.json' ||
        f.name === 'draft_biz_config.json' ||
        f.name === 'draft_agency_config.json' ||
        f.name === 'key_value.json' ||
        f.name === 'performance_opt_info.json' ||
        f.name === 'timeline_layout.json'
      );

      if (!relevantFiles.find(f => f.name === 'draft_content.json') || !relevantFiles.find(f => f.name === 'draft_meta_info.json')) {
        throw new Error('Selected folder must contain draft_content.json and draft_meta_info.json');
      }

      const template = await importTemplateFromFolder(relevantFiles);
      await saveTemplate(template);
      setTemplates(prev => [...prev, template]);
      addLog(`Imported template: ${template.name} (root: ${template.detectedDraftsRoot})`);

      // Auto-save detected drafts root to settings
      if (template.detectedDraftsRoot) {
        const newSettings: AppSettings = {
          ...(settings || { draftsRootPath: '', username: '' }),
          draftsRootPath: template.detectedDraftsRoot,
          username: settings?.username || '',
        };
        await setSetting('appSettings', newSettings);
        setSettings(newSettings);
        addLog(`Auto-detected drafts root: ${template.detectedDraftsRoot}`);
      }

      return template;
    } catch (e: any) {
      if (e.name !== 'AbortError') {
        addLog(`Template import error: ${e.message}`, 'error');
      }
      return null;
    }
  }, [settings, addLog]);

  const removeTemplate = useCallback(async (id: string) => {
    await deleteTemplate(id);
    setTemplates(prev => prev.filter(t => t.id !== id));
    addLog(`Deleted template: ${id}`);
  }, [addLog]);

  const loadSettings = useCallback(async () => {
    const s = await getSetting('appSettings');
    setSettings(s || { draftsRootPath: '', username: '' });
  }, []);

  const saveSettings = useCallback(async (newSettings: AppSettings) => {
    await setSetting('appSettings', newSettings);
    setSettings(newSettings);
    addLog(`Saved settings: root=${newSettings.draftsRootPath}`);
  }, [addLog]);

  useEffect(() => {
    loadProjects();
    loadTemplates();
    loadSettings();
  }, [loadProjects, loadTemplates, loadSettings]);


  // ═══════════════ v2 actions ═══════════════

  const applySnap = useCallback((snap: Partial<Project>) => {
    skipHistoryRef.current = true;
    updateProject(snap).finally(() => { skipHistoryRef.current = false; });
  }, [updateProject]);

  const undo = useCallback(() => {
    const h = historyRef.current;
    const cur = latestRef.current;
    const e = h.past.pop();
    if (!e || !cur) return;
    const redoSnap: any = {};
    Object.keys(e.snap).forEach((k) => { redoSnap[k] = (cur as any)[k]; });
    h.future.push(redoSnap);
    applySnap(e.snap);
    setHistoryVersion((v) => v + 1);
  }, [applySnap]);

  const redo = useCallback(() => {
    const h = historyRef.current;
    const cur = latestRef.current;
    const snap = h.future.pop();
    if (!snap || !cur) return;
    const undoSnap: any = {};
    Object.keys(snap).forEach((k) => { undoSnap[k] = (cur as any)[k]; });
    h.past.push({ snap: undoSnap, sig: Object.keys(snap).sort().join(','), at: 0 });
    applySnap(snap);
    setHistoryVersion((v) => v + 1);
  }, [applySnap]);

  const writeSettings = useCallback(async (patch: Partial<AppSettings>) => {
    const next = { ...(appSettingsRef.current || { draftsRootPath: '', username: '' }), ...patch };
    await setSetting('appSettings', next);
    appSettingsRef.current = next;
    setSettings(next);
  }, []);

  const setMusic = useCallback(async (file: File | null) => {
    const cur = latestRef.current;
    if (!cur) return;
    const mix = { ...DEFAULT_AUDIO_MIX, ...(cur.audioMix || {}) };
    if (!file) {
      await updateProject({ audioMix: { ...mix, musicBlobId: undefined, musicName: undefined } });
      return;
    }
    const id = 'music_' + genId();
    await saveBlob(id, file);
    await updateProject({ audioMix: { ...mix, musicBlobId: id, musicName: file.name } });
    addLog(`Background music added: ${file.name}`);
  }, [updateProject, addLog]);

  const detectSilence = useCallback(async (thresholdDb: number, minGap: number): Promise<number> => {
    const cur = latestRef.current;
    if (!cur) return 0;
    const blobs = await resolveAllAudioBlobs(cur);
    if (!blobs.length) throw new Error('No audio found for this project.');
    const { buffer } = await decodeAudioParts(blobs);
    const cuts = computeSilenceCuts(buffer, thresholdDb, minGap);
    await updateProject({ silence: { enabled: true, thresholdDb, minGap, cuts } });
    const removed = cuts.reduce((s2, c) => s2 + (c.end - c.start), 0);
    addLog(`Silence remover: ${cuts.length} pauses, ${removed.toFixed(1)}s will be cut (non-destructive — Undo or turn off any time).`);
    return removed;
  }, [resolveAllAudioBlobs, updateProject, addLog]);

  const clearSilence = useCallback(async () => {
    const cur = latestRef.current;
    if (!cur) return;
    await updateProject({ silence: { enabled: false, thresholdDb: cur.silence?.thresholdDb ?? -40, minGap: cur.silence?.minGap ?? 0.6, cuts: [] } });
  }, [updateProject]);

  const saveRecipe = useCallback(async (name: string) => {
    const cur = latestRef.current;
    if (!cur) return;
    const r: Recipe = {
      id: genId(), name: name.trim() || 'My recipe', createdAt: Date.now(),
      captions: cur.captions ? { ...cur.captions, edits: undefined } : undefined,
      grade: cur.grade ? { ...cur.grade, perClip: undefined } : undefined,
      autoAnimation: cur.autoAnimation,
      audioMix: cur.audioMix,
      silence: cur.silence ? { enabled: cur.silence.enabled, thresholdDb: cur.silence.thresholdDb, minGap: cur.silence.minGap } : undefined,
      videoExport: cur.videoExport,
      templateStyle: cur.autoAnimation?.style,
      docStyle: cur.docStyle,
      templateLook: cur.templateLook,
    };
    await writeSettings({ recipes: [...(appSettingsRef.current?.recipes || []), r] });
    addLog(`Saved recipe: ${r.name}`);
  }, [writeSettings, addLog]);

  const applyRecipe = useCallback(async (id: string) => {
    const r = appSettingsRef.current?.recipes?.find((x) => x.id === id);
    const cur = latestRef.current;
    if (!r || !cur) return;
    const up: Partial<Project> = {};
    if (r.captions) up.captions = { ...r.captions, edits: cur.captions?.edits };
    if (r.grade) up.grade = { ...r.grade, perClip: cur.grade?.perClip };
    if (r.autoAnimation) up.autoAnimation = r.autoAnimation;
    if (r.audioMix) up.audioMix = r.audioMix;
    if (r.videoExport) up.videoExport = r.videoExport;
    if (r.silence) up.silence = { ...r.silence, cuts: cur.silence?.cuts || [] };
    if (r.docStyle) up.docStyle = r.docStyle;
    if (r.templateLook) up.templateLook = r.templateLook;
    await updateProject(up);
    addLog(`Applied recipe: ${r.name}`);
  }, [updateProject, addLog]);

  const deleteRecipe = useCallback(async (id: string) => {
    await writeSettings({ recipes: (appSettingsRef.current?.recipes || []).filter((x) => x.id !== id) });
  }, [writeSettings]);

  const saveCaptionPreset = useCallback(async (style: CaptionStyleDef) => {
    const st = { ...style, id: style.id?.startsWith('user-') ? style.id : 'user-' + genId() };
    const list = (appSettingsRef.current?.captionPresets || []).filter((x) => x.id !== st.id);
    await writeSettings({ captionPresets: [...list, st] });
    const cur = latestRef.current;
    if (cur) await updateProject({ captions: { ...(cur.captions || { enabled: true, styleId: st.id }), styleId: st.id, overrides: undefined, custom: undefined } });
    addLog(`Saved caption preset: ${st.name}`);
  }, [writeSettings, updateProject, addLog]);

  const deleteCaptionPreset = useCallback(async (id: string) => {
    await writeSettings({ captionPresets: (appSettingsRef.current?.captionPresets || []).filter((x) => x.id !== id) });
  }, [writeSettings]);

  // ─── Auto build (audio-only → generated visuals → existing timeline builder) ───

  const [autoJob, setAutoJob] = useState<AutoJobState | null>(null);
  const [pendingAutoBuild, setPendingAutoBuild] = useState(false);
  const autoCancelRef = useRef(false);

  const withFlags = (seg: Segment, media: MediaItem[]): Segment => ({
    ...seg, matchedMedia: media,
    hasVideo: media.some((m) => m.kind === 'video'),
    hasImages: media.some((m) => m.kind === 'image'),
    hasMedia: media.length > 0,
  });

  const makeVisual = useCallback(async (seg: Segment, projectName: string, style: string | undefined, seed: number, prevDesign?: string): Promise<MediaItem> => {
    const keywords = keywordsFor(seg, projectName);
    let design: VisualDesignId = pickDesign(keywords, seed, style);
    if (design === prevDesign) design = VISUAL_DESIGNS[(VISUAL_DESIGNS.findIndex((d) => d.id === design) + 1 + (seed % 3)) % VISUAL_DESIGNS.length].id;
    const blob = await generateVisualBlob(design, keywords, seg.text, seed);
    const id = genId();
    await saveBlob(id, blob);
    const generated: GeneratedVisual = { design, keywords, seed };
    return { id, kind: 'image', name: `${seg.index}.jpg`, segment: seg.index, subIndex: 0, blobId: id, size: blob.size, width: 1920, height: 1080, generated };
  }, []);

  /** Search all free providers for a segment and save the first unused image. */
  const fetchStockFor = useCallback(async (seg: Segment, projectName: string, used: Set<string>, query?: string): Promise<MediaItem | null> => {
    const keys = { pexelsKey: appSettingsRef.current?.pexelsKey, pixabayKey: appSettingsRef.current?.pixabayKey };
    const qs = query ? [query] : queriesFor(keywordsFor(seg, projectName));
    for (const q of qs) {
      const results: StockResult[] = await searchStock(q, keys, undefined, used);
      for (const r of results) {
        if (!r.fileUrl || used.has(r.fileUrl)) continue;
        try {
          const blob = await downloadStock(r);
          used.add(r.fileUrl);
          const id = genId();
          await saveBlob(id, blob);
          return { id, kind: 'image', name: `${seg.index}.jpg`, segment: seg.index, subIndex: 0, blobId: id, size: blob.size, width: r.width, height: r.height, source: toMediaSource(r, q) };
        } catch { /* try the next result */ }
      }
    }
    return null;
  }, []);

  const queueAutoBuild = useCallback(() => setPendingAutoBuild(true), []);
  const cancelAutoBuild = useCallback(() => { autoCancelRef.current = true; cancelTranscribeRef.current = true; }, []);
  const dismissAutoJob = useCallback(() => setAutoJob(null), []);

  const runAutoBuild = useCallback(async () => {
    setPendingAutoBuild(false);
    let cur = latestRef.current;
    if (!cur) return;
    // Ask for folder access now, while the click still counts as a user gesture.
    await requestReadPermissions(projectHandlesRef.current);
    autoCancelRef.current = false;
    const job: AutoJobState = { stage: 'transcribe', message: 'Transcribing audio…', progress: 0.05, segments: [] };
    const push = () => setAutoJob({ ...job, segments: [...job.segments] });
    push();
    try {
      // 1) Transcribe with the existing pipeline (unchanged) when needed.
      if (!cur.transcript?.length || !cur.processed) {
        await runPipeline();
        await new Promise((r) => setTimeout(r, 80));
        cur = latestRef.current!;
      }
      if (autoCancelRef.current) { job.stage = 'cancelled'; job.message = 'Cancelled'; push(); return; }

      // 2) Your own media (optional folder), scanned first so it can shape the segments.
      const own = await scanMediaFolders(cur);
      const looseCount = own.filter((it) => it.unnumbered).length;
      let maxNum = own.reduce((m, it) => Math.max(m, it.unnumbered ? 0 : it.segment), 0);
      // Files without numbers (e.g. "ChatGPT Image….png") each get a segment too, in name order.
      if (looseCount) maxNum = Math.max(maxNum, new Set(own.filter((it) => !it.unnumbered).map((it) => it.segment)).size + looseCount);
      // Segments: keep a pasted script's segments. No script → one segment per
      // numbered file when you gave media (1.jpg → segment 1…), else sentence groups.
      let segs: Segment[] = cur.segments;
      if (!segs.length) {
        const groups = maxNum >= 2 && maxNum <= 2000
          ? segmentsFromTranscriptN(cur.transcript || [], cur.audioDuration, maxNum)
          : segmentsFromTranscript(cur.transcript || [], cur.audioDuration);
        segs = groups.map((g, i) => ({
          id: genId(), index: i + 1, text: g.text, startTime: g.startTime, endTime: g.endTime,
          confidence: cur!.transcript?.length ? 1 : 0, lowConfidence: !cur!.transcript?.length,
          matchedMedia: [], hasVideo: false, hasImages: false, hasMedia: false,
        }));
        addLog(maxNum >= 2
          ? `Auto mode: ${segs.length} segments — one per media file (${own.length} file(s) found).`
          : `Auto mode: ${segs.length} segments from the transcript.`);
      }
      if (looseCount && !cur.segments.length) {
        const placed = placeUnnumbered(own, segs.map((sg) => sg.index));
        setScanReport((r) => { if (!r) return r; const c = { ...r, unnumbered: [...r.unnumbered], ordered: [...(r.ordered || [])] }; noteOrdered(c, own, placed); return c; });
        if (placed.length) addLog(`${placed.length} file(s) without a number in the name — used in name order: ${placed.slice(0, 8).join(', ')}${placed.length > 8 ? ' …' : ''}`);
      }
      if (own.length) {
        const bySeg = new Map<number, MediaItem[]>();
        for (const m of own) bySeg.set(m.segment, [...(bySeg.get(m.segment) || []), m]);
        segs = segs.map((sg) => (sg.matchedMedia.length ? sg : withFlags(sg, (bySeg.get(sg.index) || []).sort(naturalSort))));
      }
      job.segments = segs.map((sg) => ({ index: sg.index, status: sg.matchedMedia.length ? 'own' : 'pending', keywords: keywordsFor(sg, cur!.name) }));
      job.stage = 'visuals'; job.message = 'Finding free images…'; job.progress = 0.4; push();

      // 3) Free stock images per segment (3 at a time). Nothing found → left
      //    empty so the existing rule extends the previous image over it.
      const style = cur.autoAnimation?.style;
      const used = new Set<string>(segs.flatMap((sg) => sg.matchedMedia.map((m) => m.source?.fileUrl || '')).filter(Boolean));
      const todo = segs.map((sg, i) => i).filter((i) => !segs[i].matchedMedia.length);
      let doneN = 0;
      const worker = async () => {
        while (todo.length && !autoCancelRef.current) {
          const i = todo.shift()!;
          const sg = segs[i];
          job.segments[i].status = 'searching'; push();
          let item = await fetchStockFor(sg, cur!.name, used).catch(() => null);
          if (!item && appSettingsRef.current?.textCardFallback) item = await makeVisual(sg, cur!.name, style, sg.index * 17 + 3);
          if (item) { segs[i] = withFlags(sg, [item]); job.segments[i].status = item.source ? 'downloaded' : 'done'; job.segments[i].provider = item.source?.provider; }
          else job.segments[i].status = 'not-found';
          doneN++;
          job.progress = 0.4 + 0.45 * (doneN / Math.max(1, segs.length));
          job.message = `Finding free images… ${doneN}/${segs.length}`;
          push();
        }
      };
      await Promise.all([worker(), worker(), worker()]);
      const notFound = job.segments.filter((x) => x.status === 'not-found').length;
      if (notFound) addLog(`${notFound} segment(s) had no free image — the previous image extends over them. Use Re-fetch or add your own.`, 'warn');
      if (autoCancelRef.current) { job.stage = 'cancelled'; job.message = 'Cancelled — project kept as is'; push(); return; }

      // 4) Existing timeline builder (unchanged) — empty segments extend the previous image.
      job.stage = 'timeline'; job.message = 'Building timeline…'; job.progress = 0.9; push();
      const clips = buildTimeline(segs);
      await updateProject({ segments: segs, clips, processed: true, autoMedia: true });
      job.stage = 'style'; job.message = 'Applying style…'; job.progress = 0.97; push();
      // Video template style chosen in the wizard → place its story templates on the new segments.
      const pack = videoStyle(cur.autoAnimation?.pack);
      const now = latestRef.current;
      if (pack && now && !(now.templateInstances || []).some((t) => t.auto)) {
        const tpl = buildAutoTemplates(pack, now);
        if (tpl.length) { await updateProject({ templateInstances: [...(now.templateInstances || []), ...tpl].sort((a, b) => a.start - b.start) }); addLog(`${pack.name}: placed ${tpl.length} story template(s).`); }
      }
      await new Promise((r) => setTimeout(r, 150));
      job.stage = 'done'; job.message = `Ready — ${clips.length} clips`; job.progress = 1; push();
      addLog(`Auto build complete: ${segs.length} segments, ${clips.length} clips.`);
    } catch (e: any) {
      job.stage = 'error'; job.error = e.message; job.message = 'Failed'; push();
      addLog(`Auto build failed: ${e.message}`, 'error');
    }
  }, [runPipeline, scanMediaFolders, updateProject, addLog, makeVisual, fetchStockFor]);

  const rebuildWith = useCallback(async (segs: Segment[]) => {
    await updateProject({ segments: segs, clips: buildTimeline(segs) });
  }, [updateProject]);

  const regenerateVisual = useCallback(async (segIndex: number) => {
    const cur = latestRef.current;
    if (!cur) return;
    const i = cur.segments.findIndex((s2) => s2.index === segIndex);
    if (i < 0) return;
    const sg = cur.segments[i];
    const old = sg.matchedMedia.find((m) => m.generated);
    const seed = (old?.generated?.seed ?? segIndex * 17) + 101;
    const item = await makeVisual(sg, cur.name, cur.autoAnimation?.style, seed, old?.generated?.design);
    const segs = [...cur.segments];
    segs[i] = withFlags(sg, [item, ...sg.matchedMedia.filter((m) => !m.generated)]);
    await rebuildWith(segs);
  }, [makeVisual, rebuildWith]);

  const setSegmentOwnMedia = useCallback(async (segIndex: number, files: File[], mode: 'replace' | 'append' = 'replace') => {
    const cur = latestRef.current;
    if (!cur || !files.length) return;
    const i = cur.segments.findIndex((s2) => s2.index === segIndex);
    if (i < 0) return;
    const keep = mode === 'append' ? cur.segments[i].matchedMedia : [];
    const items: MediaItem[] = [];
    const skipped: string[] = [];
    for (let k = 0; k < files.length; k++) {
      const f = files[k];
      const kind = isVideoFile(f.name) || isConvertibleVideo(f.name) ? 'video' : isImageFile(f.name) || isConvertibleImage(f.name) ? 'image' : null;
      if (!kind) { skipped.push(f.name); continue; }
      const id = genId();
      const prep = await prepareMedia(f, kind, id, isConvertibleImage(f.name) || isConvertibleVideo(f.name));
      if (!prep) { skipped.push(f.name); continue; }
      if (!prep.blobId) await saveBlob(id, prep.file);
      items.push({ id, kind: prep.kind, name: f.name, segment: segIndex, subIndex: keep.length + k, blobId: prep.blobId || id, size: prep.file.size, duration: prep.kind === 'video' ? prep.duration : undefined });
    }
    if (skipped.length) addLog(`Not added (unsupported or unreadable): ${skipped.join(', ')}`, 'warn');
    if (!items.length) return;
    const segs = [...cur.segments];
    segs[i] = withFlags(cur.segments[i], [...keep, ...items]);
    await rebuildWith(segs);
    addLog(`Segment ${segIndex}: ${mode === 'append' ? 'added' : 'replaced with'} ${items.length} file(s).`);
  }, [rebuildWith, addLog, prepareMedia]);

  const removeSegmentMedia = useCallback(async (segIndex: number, mediaId: string) => {
    const cur = latestRef.current;
    if (!cur) return;
    const i = cur.segments.findIndex((s2) => s2.index === segIndex);
    if (i < 0) return;
    const segs = [...cur.segments];
    segs[i] = withFlags(cur.segments[i], cur.segments[i].matchedMedia.filter((m) => m.id !== mediaId));
    await rebuildWith(segs);
  }, [rebuildWith]);

  /**
   * Delete media and put something else in exactly the same place: a new
   * matching free image or video for the segment's words, the user's own files
   * (in order), or nothing (the previous image extends, as before). Segment
   * times never change — only what is shown inside them.
   */
  const replaceMedia = useCallback(async (targets: { segIndex: number; mediaId: string }[], how: 'image' | 'video' | 'gap' | 'files', files?: File[]): Promise<{ replaced: number; failed: number }> => {
    const cur = latestRef.current;
    if (!cur || !targets.length) return { replaced: 0, failed: 0 };
    const segs = [...cur.segments];
    const used = new Set<string>(segs.flatMap((sg) => sg.matchedMedia.map((m) => m.source?.fileUrl || '')).filter(Boolean));
    const keys = { pexelsKey: appSettingsRef.current?.pexelsKey, pixabayKey: appSettingsRef.current?.pixabayKey };
    let replaced = 0, failed = 0, fileIdx = 0;
    for (const tg of targets) {
      const i = segs.findIndex((x) => x.index === tg.segIndex);
      if (i < 0) { failed++; continue; }
      const sg = segs[i];
      const pos = sg.matchedMedia.findIndex((m) => m.id === tg.mediaId);
      let item: MediaItem | null = null;
      if (how === 'image') {
        item = await fetchStockFor(sg, cur.name, used);
      } else if (how === 'video') {
        for (const q of queriesFor(keywordsFor(sg, cur.name))) {
          const list = await searchStockVideo(q, keys, undefined, used);
          for (const r of list) {
            try {
              const blob = await downloadStockVideo(r);
              used.add(r.fileUrl);
              const id = genId();
              const file = new File([blob], `${sg.index}.${/webm/i.test(blob.type) ? 'webm' : 'mp4'}`, { type: blob.type });
              const prep = await prepareMedia(file, 'video', id, false);
              if (!prep) continue;
              if (!prep.blobId) await saveBlob(id, prep.file);
              item = { id, kind: 'video', name: file.name, segment: sg.index, subIndex: 0, blobId: prep.blobId || id, size: prep.file.size, duration: prep.duration, width: r.width, height: r.height, source: toMediaSource(r, q) };
              break;
            } catch { /* next result */ }
          }
          if (item) break;
        }
      } else if (how === 'files' && files?.length) {
        const fl = files[fileIdx++ % files.length];
        const kind = isVideoFile(fl.name) || isConvertibleVideo(fl.name) ? 'video' : isImageFile(fl.name) || isConvertibleImage(fl.name) ? 'image' : null;
        if (kind) {
          const id = genId();
          const prep = await prepareMedia(fl, kind, id, isConvertibleImage(fl.name) || isConvertibleVideo(fl.name));
          if (prep) {
            if (!prep.blobId) await saveBlob(id, prep.file);
            item = { id, kind: prep.kind, name: fl.name, segment: sg.index, subIndex: 0, blobId: prep.blobId || id, size: prep.file.size, duration: prep.kind === 'video' ? prep.duration : undefined };
          }
        }
      }
      if (how !== 'gap' && !item) { failed++; continue; }
      const media = [...sg.matchedMedia];
      if (item) {
        item.subIndex = pos >= 0 ? media[pos].subIndex : media.length;
        if (pos >= 0) media[pos] = item; else media.push(item);
      } else if (pos >= 0) media.splice(pos, 1);
      segs[i] = withFlags(sg, media);
      replaced++;
    }
    if (replaced) await rebuildWith(segs);
    const what = how === 'image' ? 'new matching image' : how === 'video' ? 'new matching video' : how === 'files' ? 'your file' : 'nothing (previous image extends)';
    addLog(`Replaced ${replaced} item(s) with ${what}${failed ? ` · ${failed} could not be replaced` : ''}.`, failed ? 'warn' : 'info');
    return { replaced, failed };
  }, [fetchStockFor, prepareMedia, rebuildWith, addLog]);

  const fillMissingWithVisuals = useCallback(async () => {
    const cur = latestRef.current;
    if (!cur) return;
    const segs = [...cur.segments];
    let n = 0;
    for (let i = 0; i < segs.length; i++) {
      if (segs[i].matchedMedia.length) continue;
      segs[i] = withFlags(segs[i], [await makeVisual(segs[i], cur.name, cur.autoAnimation?.style, segs[i].index * 17 + 3)]);
      n++;
    }
    if (n) { await rebuildWith(segs); addLog(`Generated ${n} visual(s) for segments without media.`); }
  }, [makeVisual, rebuildWith, addLog]);

  const refetchSegment = useCallback(async (segIndex: number, query?: string): Promise<boolean> => {
    const cur = latestRef.current;
    if (!cur) return false;
    const i = cur.segments.findIndex((s2) => s2.index === segIndex);
    if (i < 0) return false;
    const used = new Set<string>(cur.segments.flatMap((sg) => sg.matchedMedia.map((m) => m.source?.fileUrl || '')).filter(Boolean));
    const item = await fetchStockFor(cur.segments[i], cur.name, used, query?.trim() || undefined);
    if (!item) { addLog(`Segment ${segIndex}: no new free image found${query ? ` for “${query}”` : ''}.`, 'warn'); return false; }
    const segs = [...cur.segments];
    segs[i] = withFlags(cur.segments[i], [item]);
    await rebuildWith(segs);
    addLog(`Segment ${segIndex}: new image from ${item.source?.provider} (${item.source?.license}).`);
    return true;
  }, [fetchStockFor, rebuildWith, addLog]);

  const fillMissingWithStock = useCallback(async (): Promise<number> => {
    const cur = latestRef.current;
    if (!cur) return 0;
    const segs = [...cur.segments];
    const used = new Set<string>(segs.flatMap((sg) => sg.matchedMedia.map((m) => m.source?.fileUrl || '')).filter(Boolean));
    let n = 0;
    for (let i = 0; i < segs.length; i++) {
      if (segs[i].matchedMedia.length) continue;
      const item = await fetchStockFor(segs[i], cur.name, used).catch(() => null);
      if (item) { segs[i] = withFlags(segs[i], [item]); n++; }
    }
    if (n) { await rebuildWith(segs); addLog(`Found free images for ${n} empty segment(s).`); }
    return n;
  }, [fetchStockFor, rebuildWith, addLog]);

  // ─── Transcribe for captions only ─────────────────────────
  // Uses the same engines in the same order as Process (offline engine → Groq
  // if chosen → in-browser), but only stores the words: no re-alignment, no
  // timeline rebuild, so your segments and image timing stay untouched.
  const [captionJob, setCaptionJob] = useState<{ message: string; progress: number } | null>(null);
  const transcribeForCaptions = useCallback(async (): Promise<boolean> => {
    const cur = latestRef.current;
    if (!cur) return false;
    cancelTranscribeRef.current = false;
    setCaptionJob({ message: 'Loading audio…', progress: 0 });
    try {
      const audioBlobs = await resolveAllAudioBlobs(cur);
      if (!audioBlobs.length) throw new Error('no voiceover audio found in this project');
      let durations = cur.audioPartDurations;
      if (!durations?.length || durations.length !== audioBlobs.length) durations = (await decodeAudioParts(audioBlobs)).durations;
      const offsets = buildPartOffsets(durations);
      const onPart = (part: number, total: number, fraction: number) =>
        setCaptionJob({ message: `Transcribing for captions — part ${part + 1}/${total}, ${Math.round(fraction * 100)}%`, progress: (part + fraction) / total });
      const useOnline = settings?.transcriptionMode === 'online' && !!settings?.groqApiKey && onlineAvailable();
      let words: TranscriptWord[] | null = null;
      if (useOnline) {
        words = await transcribeOnline(audioBlobs, offsets, settings!.groqApiKey!, onPart, () => cancelTranscribeRef.current);
      } else {
        if (await nativeAvailable()) {
          try {
            words = await transcribeNative(audioBlobs, offsets, onPart, () => cancelTranscribeRef.current,
              (engine, failed) => { addLog(`Captions: offline engine ${engine} build.`); for (const f of failed) addLog(`Engine build skipped — ${f}`, 'warn'); });
          } catch (e: any) {
            if (e?.name === 'TranscriptionCancelled') throw e;
            addLog(`Fast offline engine failed (${e.message}); using the in-browser engine (slower).`, 'warn');
          }
        }
        if (!words) {
          words = await transcribeAudioParts(audioBlobs, offsets, (p) => setCaptionJob({ message: `Loading speech model… ${Math.round(p.progress)}%`, progress: 0 }),
            onPart, () => cancelTranscribeRef.current);
        }
      }
      if (!words.length) throw new Error('no speech was recognised');
      const now = latestRef.current!;
      await updateProject({ transcript: words, captions: { ...(now.captions || { styleId: 'karaoke', animate: true }), enabled: true } as any });
      addLog(`Captions ready: ${words.length} words from your voiceover (segments and timing unchanged).`);
      return true;
    } catch (e: any) {
      console.warn('transcribeForCaptions', e);
      addLog(e?.name === 'TranscriptionCancelled' ? 'Caption transcription stopped.' : `Could not transcribe for captions: ${e.message}`, 'warn');
      return false;
    } finally {
      setCaptionJob(null);
    }
  }, [resolveAllAudioBlobs, settings, addLog, updateProject]);

  /** Re-scan the media folders now (with fresh permission from this click) and report. */
  const rescanMedia = useCallback(async (): Promise<ScanReport | null> => {
    const cur = latestRef.current;
    if (!cur) return null;
    await requestReadPermissions(projectHandlesRef.current);
    await scanMediaFolders(cur);
    return null;
  }, [scanMediaFolders]);

  const h = historyRef.current;
  void historyVersion;

  const value: StoreContextValue = {
    projects,
    currentProject,
    logs,
    storageInfo,
    loading,
    whisperModelProgress,
    loadProjects,
    createProject,
    openProject,
    closeProject,
    removeProject,
    skipTranscription,
    transcribeForCaptions,
    captionJob,
    updateProject,
    updateSegments,
    retimeSegments,
    runPipeline,
    reconnectFolders,
    exportDraft,
    exportFallback,
    simulateTestExport,
    setClipAnimation,
    applyAnimation,
    applyAnimationSequence,
    applyRandomAnimation,
    clearClipAnimations,
    clearAllAnimations,
    toggleFavoriteAnimation,
    setAnimationSpeed,
    adjustClipSpeed,
    resetClipSpeed,
    setTransition,
    applyTransition,
    clearAllTransitions,
    setTransitionDuration,
    videoExportState,
    lastExportStats,
    startVideoExport,
    cancelVideoExport,
    nativeExport,
    videoExportFolder,
    lastExportPath,
    pickVideoExportFolder,
    revealLastExport,
    exportVideo,
    importTemplate,
    templates,
    loadTemplates,
    removeTemplate,
    settings,
    loadSettings,
    saveSettings,
    addLog,
    clearLogs,
    undo, redo,
    canUndo: h.past.length > 0,
    canRedo: h.future.length > 0,
    saveState,
    startMultiExport,
    setMusic, detectSilence, clearSilence,
    saveRecipe, applyRecipe, deleteRecipe,
    saveCaptionPreset, deleteCaptionPreset,
    autoJob, pendingAutoBuild, queueAutoBuild, runAutoBuild, cancelAutoBuild, dismissAutoJob,
    regenerateVisual, setSegmentOwnMedia, removeSegmentMedia, fillMissingWithVisuals,
    refetchSegment, fillMissingWithStock, replaceMedia,
    scanReport, rescanMedia,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

// ─── Video duration probing ───────────────────────────────────
function probeVideoDuration(file: File | Blob): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.onloadedmetadata = () => {
      const dur = video.duration;
      URL.revokeObjectURL(url);
      resolve(dur || 0);
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(0);
    };
    video.src = url;
  });
}
