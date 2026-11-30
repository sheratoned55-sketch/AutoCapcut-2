import { useEffect, useState } from 'react';
import { Folder, Images, X, Info, Check, AlertTriangle } from 'lucide-react';
import { pickFolder, listDirFiles, isImageFile, isVideoFile } from '../lib/fs';
import { ACCEPT_MEDIA, isConvertibleImage, isConvertibleVideo } from '../lib/convert';
import { parseMediaName } from '../lib/matching';
import { pickFiles } from './ui';

export interface MediaPick { mode: 'native' | 'fallback'; handle?: FileSystemDirectoryHandle; files?: File[]; label: string }

interface Summary {
  images: number; videos: number; numbered: number; unnumbered: number; other: number;
  names: string[]; thumbs: string[]; error?: string;
}

const isMedia = (n: string) => isImageFile(n) || isVideoFile(n) || isConvertibleImage(n) || isConvertibleVideo(n);
const isPic = (n: string) => isImageFile(n) || isConvertibleImage(n);

/** Look inside what was picked so the user SEES their pictures were found. */
async function summarize(pick: MediaPick): Promise<{ s: Summary; urls: string[] }> {
  let files: { name: string; get: () => Promise<File> }[] = [];
  if (pick.handle) {
    const list = await listDirFiles(pick.handle);
    files = list.map((f) => ({ name: f.path, get: () => f.handle.getFile() }));
  } else {
    files = (pick.files || []).map((f) => ({ name: (f as any).webkitRelativePath || f.name, get: async () => f }));
  }
  const media = files.filter((f) => isMedia(f.name.split('/').pop() || f.name))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
  const s: Summary = { images: 0, videos: 0, numbered: 0, unnumbered: 0, other: files.length - media.length, names: [], thumbs: [] };
  for (const f of media) {
    const base = f.name.split('/').pop() || f.name;
    if (isPic(base)) s.images++; else s.videos++;
    if (parseMediaName(base)) s.numbered++; else s.unnumbered++;
  }
  s.names = media.slice(0, 40).map((f) => f.name);
  const urls: string[] = [];
  for (const f of media.filter((m) => isImageFile(m.name)).slice(0, 8)) {
    try { urls.push(URL.createObjectURL(await f.get())); } catch { /* unreadable file: skip thumbnail */ }
  }
  s.thumbs = urls;
  return { s, urls };
}

/**
 * Choose media as a folder OR as files (the Windows folder window hides files,
 * which looks like "no images" — the file picker shows them with thumbnails),
 * or drop them here. Shows what was found right away.
 */
export function MediaPicker({ value, onChange, title = 'Images & videos', hint }: {
  value: MediaPick | null; onChange: (v: MediaPick | null) => void; title?: string; hint?: string;
}) {
  const [sum, setSum] = useState<Summary | null>(null);
  const [drag, setDrag] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    setSum(null);
    if (!value) return;
    let alive = true; let urls: string[] = [];
    summarize(value).then((r) => { urls = r.urls; if (alive) setSum(r.s); else r.urls.forEach((u) => URL.revokeObjectURL(u)); })
      .catch((e) => { if (alive) setSum({ images: 0, videos: 0, numbered: 0, unnumbered: 0, other: 0, names: [], thumbs: [], error: e?.message || 'Could not read the folder' }); });
    return () => { alive = false; urls.forEach((u) => URL.revokeObjectURL(u)); };
  }, [value]);

  const chooseFolder = async () => {
    setErr('');
    try {
      const r = await pickFolder();
      onChange({ ...r, label: r.handle ? `Folder: ${r.handle.name}` : `${r.files?.length || 0} file(s)` });
    } catch (e: any) { if (e?.name !== 'AbortError') setErr(e?.message || String(e)); }
  };
  const chooseFiles = async () => {
    setErr('');
    const files = (await pickFiles(ACCEPT_MEDIA)).filter((f) => isMedia(f.name));
    if (files.length) onChange({ mode: 'fallback', files, label: `${files.length} file(s) selected` });
  };
  const drop = (list: File[]) => {
    const files = list.filter((f) => isMedia(f.name));
    if (files.length) onChange({ mode: 'fallback', files, label: `${files.length} file(s) dropped` });
    else setErr('No images or videos in what you dropped (folders: open them and drop the files).');
  };

  const total = sum ? sum.images + sum.videos : 0;
  return (
    <div data-qa="media-picker"
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); drop(Array.from(e.dataTransfer.files)); }}
      className={`rounded-lg border ${drag ? 'border-accent bg-accent-soft' : 'border-ink-600 bg-ink-900/60'} p-3 space-y-2`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-ink-100">{title}</span>
        {value && <button onClick={() => onChange(null)} className="text-ink-400 hover:text-red-400 flex items-center gap-1 text-2xs" aria-label="Remove media"><X size={12} /> remove</button>}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" data-qa="pick-files" onClick={chooseFiles}
          className="flex items-center gap-2 rounded-md bg-accent hover:bg-accent-hover text-white text-xs font-medium px-3 py-2">
          <Images size={14} /> Select image / video files
        </button>
        <button type="button" data-qa="pick-folder" onClick={chooseFolder}
          className="flex items-center gap-2 rounded-md border border-ink-500 hover:border-ink-300 text-ink-100 text-xs px-3 py-2">
          <Folder size={14} /> Choose a folder
        </button>
      </div>
      <p className="text-2xs text-ink-400 leading-relaxed flex gap-1.5">
        <Info size={12} className="shrink-0 mt-0.5" />
        <span>
          {hint ? hint + ' ' : ''}Or drag & drop the files here. <b className="text-ink-300">Note:</b> the Windows “Select Folder” window only lists folders — your pictures are hidden there. That's normal: open the folder and press <b className="text-ink-300">Select Folder</b>, or use <b className="text-ink-300">Select image / video files</b> to see them. Any format works (JPG, PNG, WEBP, HEIC, TIFF, MP4, MOV, AVI…).
        </span>
      </p>
      {err && <p className="text-2xs text-red-300">{err}</p>}
      {value && !sum && <p className="text-2xs text-ink-300">Reading {value.label}…</p>}
      {value && sum && (
        <div data-qa="media-summary" className={`rounded-md border px-2.5 py-2 text-2xs ${sum.error || !total ? 'border-amber-500/50 bg-amber-500/10 text-amber-200' : 'border-emerald-600/40 bg-emerald-500/10 text-emerald-100'}`}>
          {sum.error ? (
            <p className="flex gap-1.5"><AlertTriangle size={12} className="shrink-0 mt-0.5" /> {sum.error}. Try “Select image / video files” instead.</p>
          ) : !total ? (
            <p className="flex gap-1.5"><AlertTriangle size={12} className="shrink-0 mt-0.5" /> {value.label}: no images or videos found{sum.other ? ` (${sum.other} other file(s))` : ''}. Pick the folder that directly holds your pictures, or select the files.</p>
          ) : (
            <>
              <p className="flex gap-1.5 items-center"><Check size={12} className="shrink-0" />
                <span><b>{value.label}</b> — found {sum.images} image{sum.images === 1 ? '' : 's'}{sum.videos ? `, ${sum.videos} video${sum.videos === 1 ? '' : 's'}` : ''}.
                  {sum.unnumbered > 0 && (sum.numbered > 0
                    ? ` ${sum.numbered} numbered (go to that segment), ${sum.unnumbered} without a number (fill the rest in name order).`
                    : ' No numbers in the names → used in file-name order (1st file = start of the video).')}
                </span></p>
              {sum.thumbs.length > 0 && (
                <div className="flex gap-1 mt-1.5 overflow-hidden">
                  {sum.thumbs.map((u, i) => <img key={i} src={u} alt="" className="h-10 w-16 object-cover rounded border border-ink-600 shrink-0" />)}
                  {total > sum.thumbs.length && <span className="self-center text-ink-300 pl-1">+{total - sum.thumbs.length}</span>}
                </div>
              )}
              <p className="mt-1 text-ink-300 truncate" title={sum.names.join('\n')}>{sum.names.slice(0, 6).map((n) => n.split('/').pop()).join(', ')}{total > 6 ? ' …' : ''}</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
