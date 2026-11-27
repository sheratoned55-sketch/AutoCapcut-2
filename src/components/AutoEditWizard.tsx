import { useState } from 'react';
import { FileAudio, Folder, X, ChevronUp, ChevronDown, Wand2, UploadCloud } from 'lucide-react';
import { useStore } from '../store';
import { AutoAnimationSettings, AudioMixSettings, CaptionSettings, FolderRefs, GradeSettings, Project, AudioPart } from '../types';
import { CAPTION_STYLES } from '../lib/captions';
import { DEFAULT_AUTO_ANIM, DEFAULT_GRADE } from '../lib/fx';
import { DEFAULT_AUDIO_MIX } from '../lib/audiomix';
import { genId, isAudioFile, isImageFile, isVideoFile, pickFolder, persistAudioPart, persistFolder } from '../lib/fs';
import { Btn, Modal, Toggle, Select, pickFiles } from './ui';

type Style = NonNullable<AutoAnimationSettings['style']>;

const STYLES: { id: Style; name: string; desc: string; swatch: string }[] = [
  { id: 'documentary', name: 'Documentary', desc: 'Calm Ken Burns, dissolves, serif captions', swatch: '#b08a5a' },
  { id: 'true-crime', name: 'True Crime', desc: 'Dark moody grade, grain, film burns', swatch: '#283040' },
  { id: 'ai-story', name: 'AI Story', desc: 'Teal & orange, zoom cuts, word pop', swatch: '#2a8a8f' },
  { id: 'energetic', name: 'Energetic', desc: 'Golden grade, fast cuts, bold captions', swatch: '#d99a3c' },
];

/** Style → full setup (used when no recipe is chosen). */
export function styleSetup(style: Style, captionStyle: string, captionsOn: boolean): Partial<Project> {
  const grade: GradeSettings = { ...DEFAULT_GRADE };
  const mix: AudioMixSettings = { ...DEFAULT_AUDIO_MIX, sfx: { ...DEFAULT_AUDIO_MIX.sfx } };
  const anim: AutoAnimationSettings = { ...DEFAULT_AUTO_ANIM, enabled: true, style };
  if (style === 'documentary') { grade.preset = 'vintage-film'; grade.intensity = 0.6; grade.vignette = true; grade.vignetteStrength = 0.3; anim.kenBurnsAmount = 0.08; anim.punchIn = false; }
  if (style === 'true-crime') { grade.preset = 'dark-moody'; grade.grain = true; grade.vignette = true; mix.sfx.whoosh = true; mix.sfx.onCut = 'whoosh'; mix.sfx.reveal = true; mix.sfx.onTemplate = 'impact'; }
  if (style === 'ai-story') { grade.preset = 'teal-orange'; grade.intensity = 0.8; mix.sfx.whoosh = true; anim.kenBurnsAmount = 0.12; }
  if (style === 'energetic') { grade.preset = 'golden-hour'; mix.sfx.whoosh = true; mix.sfx.onCut = 'swoosh-fast'; mix.sfx.click = true; anim.kenBurnsAmount = 0.16; anim.transitionDuration = 0.3; }
  const captions: CaptionSettings = { enabled: captionsOn, styleId: captionStyle, animate: true };
  return { grade, audioMix: mix, autoAnimation: anim, captions };
}

const DEFAULT_CAPTION: Record<Style, string> = { documentary: 'doc-serif', 'true-crime': 'karaoke', 'ai-story': 'word-pop', energetic: 'hormozi' };

export function AutoEditWizard({ onClose, initialRecipe }: { onClose: () => void; initialRecipe?: string }) {
  const store = useStore();
  const [audio, setAudio] = useState<File[]>([]);
  const [media, setMedia] = useState<{ mode: 'native' | 'fallback'; handle?: FileSystemDirectoryHandle; files?: File[]; label: string } | null>(null);
  const [name, setName] = useState('');
  const [style, setStyle] = useState<Style>('documentary');
  const [capStyle, setCapStyle] = useState(DEFAULT_CAPTION.documentary);
  const [capOn, setCapOn] = useState(true);
  const [recipe, setRecipe] = useState(initialRecipe || '');
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const recipes = store.settings?.recipes || [];

  const addFiles = (files: File[]) => {
    const a = files.filter((f) => isAudioFile(f.name));
    const m = files.filter((f) => isImageFile(f.name) || isVideoFile(f.name));
    if (a.length) { setAudio((p) => [...p, ...a]); if (!name) setName(a[0].name.replace(/\.[^.]+$/, '')); }
    if (m.length) setMedia({ mode: 'fallback', files: m, label: `${m.length} media file(s)` });
  };

  const move = (i: number, d: -1 | 1) => setAudio((p) => {
    const n = [...p]; const j = i + d;
    if (j < 0 || j >= n.length) return p;
    [n[i], n[j]] = [n[j], n[i]]; return n;
  });

  const create = async () => {
    if (!audio.length) { setErr('Add your voiceover audio first.'); return; }
    setBusy(true); setErr('');
    try {
      const mode = media?.mode === 'native' ? 'native' : 'fallback';
      const audioParts: AudioPart[] = [];
      for (const f of audio) {
        const id = genId();
        const st = await persistAudioPart({ name: f.name, blob: f }, id);
        audioParts.push({ id, name: f.name, blobId: st.blobId, size: st.size });
      }
      const folders: FolderRefs = { audioParts, mode };
      if (media) {
        const imgs = media.files?.filter((f) => isImageFile(f.name));
        const vids = media.files?.filter((f) => isVideoFile(f.name));
        if (media.mode === 'native' && media.handle) {
          const st = await persistFolder({ mode: 'native', handle: media.handle }, 'img_' + genId());
          folders.imagesHandleId = st.handleId;
        } else {
          if (imgs?.length) folders.imagesBlobIds = (await persistFolder({ mode: 'fallback', files: imgs }, 'img_' + genId())).blobIds;
          if (vids?.length) folders.videosBlobIds = (await persistFolder({ mode: 'fallback', files: vids }, 'vid_' + genId())).blobIds;
        }
      }
      await store.createProject(name.trim() || 'Auto edit', folders);
      await store.updateProject(styleSetup(style, capStyle, capOn));
      if (recipe) await store.applyRecipe(recipe);
      store.queueAutoBuild();
      onClose();
    } catch (e: any) {
      setErr(e.message);
    } finally { setBusy(false); }
  };

  return (
    <Modal title="One-Click Auto Edit" onClose={onClose} wide
      footer={<>
        <Btn onClick={onClose}>Cancel</Btn>
        <Btn variant="primary" size="lg" onClick={create} disabled={busy || !audio.length}><Wand2 size={15} /> {busy ? 'Creating…' : 'Create video'}</Btn>
      </>}>
      <div className="grid md:grid-cols-2 gap-0">
        <div className="p-5 space-y-4 md:border-r border-ink-700">
          <div
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); addFiles(Array.from(e.dataTransfer.files)); }}
            onClick={async () => addFiles(await pickFiles('audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac'))}
            className={`cursor-pointer rounded-lg border-2 border-dashed ${drag ? 'border-accent bg-accent-soft' : 'border-ink-600 hover:border-ink-400'} p-6 text-center`}>
            <UploadCloud size={26} className="mx-auto text-ink-300 mb-2" />
            <p className="text-sm text-ink-100 font-medium">Drop your voiceover here</p>
            <p className="text-2xs text-ink-400 mt-1">mp3, wav, m4a… several parts are joined in order. You can also drop numbered images/videos (1.jpg, 2.mp4…).</p>
          </div>
          {audio.length > 0 && (
            <div className="space-y-1">
              {audio.map((f, i) => (
                <div key={i} className="flex items-center gap-2 bg-ink-900 border border-ink-600 rounded px-2 py-1.5">
                  <FileAudio size={13} className="text-emerald-400 shrink-0" />
                  <span className="text-xs text-ink-100 truncate flex-1">{i + 1}. {f.name}</span>
                  <button onClick={() => move(i, -1)} className="text-ink-400 hover:text-white" aria-label="Move up"><ChevronUp size={13} /></button>
                  <button onClick={() => move(i, 1)} className="text-ink-400 hover:text-white" aria-label="Move down"><ChevronDown size={13} /></button>
                  <button onClick={() => setAudio((p) => p.filter((_, k) => k !== i))} className="text-ink-400 hover:text-red-400" aria-label="Remove"><X size={13} /></button>
                </div>
              ))}
            </div>
          )}
          <div>
            <span className="nle-label">Your media (optional)</span>
            <div className="flex items-center gap-2 mt-1.5">
              <Btn size="sm" variant="subtle" onClick={async () => {
                try { const r = await pickFolder(); setMedia({ ...r, label: r.handle ? `Folder: ${r.handle.name}` : `${r.files?.length || 0} file(s)` }); } catch { /* cancelled */ }
              }}><Folder size={13} /> Choose folder</Btn>
              {media && <span className="text-2xs text-ink-300 truncate">{media.label}</span>}
              {media && <button onClick={() => setMedia(null)} className="text-ink-400 hover:text-red-400" aria-label="Remove media"><X size={13} /></button>}
            </div>
            <p className="text-2xs text-ink-400 mt-1">Numbered files go to their segment. Other segments get free stock images (Pexels, Pixabay, Wikimedia Commons, Openverse) — add your free Pexels/Pixabay keys in Settings for the best results.</p>
          </div>
          <label className="block">
            <span className="nle-label">Project name</span>
            <input className="nle-input mt-1.5" value={name} onChange={(e) => setName(e.target.value)} placeholder="My documentary" />
          </label>
        </div>
        <div className="p-5 space-y-4">
          <div>
            <span className="nle-label">Style</span>
            <div className="grid grid-cols-2 gap-2 mt-1.5">
              {STYLES.map((s) => (
                <button key={s.id} onClick={() => { setStyle(s.id); setCapStyle(DEFAULT_CAPTION[s.id]); }}
                  className={`text-left rounded-lg border p-2.5 ${style === s.id ? 'border-accent bg-accent-soft' : 'border-ink-600 hover:border-ink-400'}`}>
                  <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-sm" style={{ background: s.swatch }} /><span className="text-sm text-white font-medium">{s.name}</span></span>
                  <span className="block text-2xs text-ink-400 mt-1">{s.desc}</span>
                </button>
              ))}
            </div>
          </div>
          <Toggle checked={capOn} onChange={setCapOn} label="Captions" hint="From your voiceover's word timings" />
          {capOn && <Select label="Caption style" value={capStyle} onChange={setCapStyle} options={[...CAPTION_STYLES, ...(store.settings?.captionPresets || [])].map((c) => ({ value: c.id, label: c.name }))} />}
          {recipes.length > 0 && (
            <Select label="Or use a saved recipe (overrides the style)" value={recipe} onChange={setRecipe}
              options={[{ value: '', label: '— none —' }, ...recipes.map((r) => ({ value: r.id, label: r.name }))]} />
          )}
          <div className="text-2xs text-ink-400 bg-ink-900 border border-ink-700 rounded p-2.5 leading-relaxed">
            Steps: <b className="text-ink-200">Transcribing</b> → <b className="text-ink-200">Finding free images</b> → <b className="text-ink-200">Building timeline</b> → <b className="text-ink-200">Applying style</b>. You can cancel at any point and edit everything afterwards.
          </div>
          {err && <p className="text-xs text-red-300">{err}</p>}
        </div>
      </div>
    </Modal>
  );
}
