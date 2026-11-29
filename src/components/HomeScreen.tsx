import { useRef, useState } from 'react';
import { Wand2, FolderInput, LayoutTemplate, FolderOpen, Trash2, Clock, AlertTriangle, HardDrive, Search, Film, Languages, BookMarked, Settings as SettingsIcon } from 'lucide-react';
import { useStore } from '../store';
import { NewProjectModal } from './NewProjectModal';
import { AutoEditWizard } from './AutoEditWizard';
import { TemplateGrid } from './nle/TemplateTab';
import { Btn, IconBtn, Modal, Select, Toggle, useT, fmtTime } from './ui';
import { formatBytes } from '../lib/render';
import { nativeSelfTest, SelfTestResult } from '../lib/native';

export function HomeScreen() {
  const store = useStore();
  const t = useT();
  const { projects, openProject, removeProject, storageInfo, loading } = store;
  const [showNew, setShowNew] = useState(false);
  const [wizard, setWizard] = useState<{ recipe?: string } | null>(null);
  const [gallery, setGallery] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [bulkAsk, setBulkAsk] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const togglePick = (id: string) => setPicked((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const deletePicked = async () => {
    setDeleting(true);
    try { for (const id of picked) await removeProject(id); } finally {
      setDeleting(false); setBulkAsk(false); setPicked(new Set()); setSelectMode(false);
    }
  };
  const [q, setQ] = useState('');
  const listRef = useRef<HTMLDivElement | null>(null);
  const lang = store.settings?.uiLang || 'en';
  const recipes = store.settings?.recipes || [];
  const filtered = projects.filter((p) => !q.trim() || p.name.toLowerCase().includes(q.trim().toLowerCase()));

  const Card = ({ icon, title, desc, onClick, primary }: { icon: React.ReactNode; title: string; desc: string; onClick: () => void; primary?: boolean }) => (
    <button onClick={onClick}
      className={`group text-left rounded-xl border p-5 h-40 flex flex-col justify-between transition-colors ${primary ? 'bg-accent border-accent hover:bg-accent-hover' : 'bg-ink-850 border-ink-700 hover:border-ink-500 hover:bg-ink-800'}`}>
      <span className={`w-10 h-10 rounded-lg flex items-center justify-center ${primary ? 'bg-white/15 text-white' : 'bg-ink-700 text-accent'}`}>{icon}</span>
      <span>
        <span className="block text-base font-semibold text-white">{title}</span>
        <span className={`block text-xs mt-1 ${primary ? 'text-white/80' : 'text-ink-300'}`}>{desc}</span>
      </span>
    </button>
  );

  return (
    <div className="min-h-screen bg-ink-900 text-ink-100">
      <header className="h-14 border-b border-ink-700 bg-ink-850 flex items-center px-6 gap-3">
        <div className="w-8 h-8 rounded-lg bg-accent flex items-center justify-center"><Film size={17} className="text-white" /></div>
        <span className="font-semibold text-white">AutoCapcut</span>
        <span className="text-2xs text-ink-400 border border-ink-600 rounded px-1.5 py-0.5">v{__APP_VERSION__}</span>
        <div className="flex-1" />
        <span className="hidden sm:flex items-center gap-1.5 text-2xs text-ink-400"><HardDrive size={12} /> {formatBytes(storageInfo.usage)} used</span>
        <IconBtn title={lang === 'ur' ? 'English labels' : 'اردو لیبل'} onClick={() => store.saveSettings({ ...(store.settings || { draftsRootPath: '', username: '' }), uiLang: lang === 'ur' ? 'en' : 'ur' })}><Languages size={16} /></IconBtn>
        <IconBtn title={t('Settings')} onClick={() => setSettingsOpen(true)}><SettingsIcon size={16} /></IconBtn>
      </header>

      <div className="max-w-6xl mx-auto px-6 py-8 space-y-8">
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card primary icon={<Wand2 size={20} />} title={t('Create from Audio (Auto)')} desc="One-Click Auto Edit: drop your voiceover, get a finished edit." onClick={() => setWizard({})} />
          <Card icon={<FolderInput size={20} />} title={t('Create from My Media')} desc="Script + numbered images/videos, matched to your audio." onClick={() => setShowNew(true)} />
          <Card icon={<LayoutTemplate size={20} />} title={t('Templates Gallery')} desc="159 animated templates — 24 Documentary Pro, 33 photo templates where you pick the images, titles, lower thirds, callouts, data & story. 16 looks × 16 animations. Hover to preview." onClick={() => setGallery(true)} />
          <Card icon={<FolderOpen size={20} />} title={t('My Projects')} desc={`${projects.length} project${projects.length === 1 ? '' : 's'} on this PC.`} onClick={() => listRef.current?.scrollIntoView({ behavior: 'smooth' })} />
        </section>

        {recipes.length > 0 && (
          <section>
            <h2 className="nle-label mb-2 flex items-center gap-1.5"><BookMarked size={12} /> {t('Recipes')} · one click</h2>
            <div className="flex flex-wrap gap-2">
              {recipes.map((r) => (
                <button key={r.id} onClick={() => setWizard({ recipe: r.id })} className="text-xs rounded-full border border-ink-600 hover:border-accent hover:text-white text-ink-200 px-3 py-1.5 bg-ink-850">
                  {r.name}
                </button>
              ))}
            </div>
          </section>
        )}

        <section ref={listRef}>
          <div className="flex items-center justify-between mb-3 gap-3">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-white">{t('Recent')}</h2>
              {projects.length > 0 && (
                <Btn size="sm" variant={selectMode ? 'subtle' : 'ghost'} onClick={() => { setSelectMode(!selectMode); setPicked(new Set()); }}>{selectMode ? 'Done' : 'Select'}</Btn>
              )}
              {selectMode && (
                <>
                  <Btn size="sm" onClick={() => setPicked(new Set(filtered.map((p) => p.id)))}>Select all</Btn>
                  <Btn size="sm" variant="danger" disabled={!picked.size} onClick={() => setBulkAsk(true)}><Trash2 size={12} /> Delete {picked.size || ''}</Btn>
                </>
              )}
            </div>
            <div className="relative w-64">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-400" />
              <input className="nle-input pl-8" placeholder={`${t('Search')} projects`} value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
          </div>
          {loading ? <p className="text-sm text-ink-400 py-10 text-center">Loading…</p>
            : filtered.length === 0 ? (
              <div className="rounded-xl border border-dashed border-ink-600 py-14 text-center">
                <p className="text-sm text-ink-300">{projects.length ? 'No matching projects.' : 'No projects yet — start with “Create from Audio (Auto)”.'}</p>
              </div>
            ) : (
              <div className="rounded-xl border border-ink-700 overflow-hidden divide-y divide-ink-700">
                {filtered.map((p) => (
                  <div key={p.id} data-qa="project-row" onClick={() => (selectMode ? togglePick(p.id) : openProject(p.id))} className={`group flex items-center gap-4 px-4 py-3 hover:bg-ink-800 cursor-pointer ${picked.has(p.id) ? 'bg-accent-soft' : 'bg-ink-850'}`}>
                    {selectMode && <input type="checkbox" readOnly checked={picked.has(p.id)} className="accent-[#7c5cff] w-4 h-4 shrink-0" aria-label={`Select ${p.name}`} />}
                    <div className="w-9 h-9 rounded-md bg-ink-700 flex items-center justify-center shrink-0">{p.autoMedia ? <Wand2 size={15} className="text-accent" /> : <Film size={15} className="text-ink-300" />}</div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-white truncate">{p.name}</div>
                      <div className="flex items-center gap-3 text-2xs text-ink-400 mt-0.5">
                        <span className="flex items-center gap-1"><Clock size={10} /> {fmtTime(p.audioDuration)}</span>
                        <span>{p.segments.length} segments</span>
                        <span>{p.clips.length} clips</span>
                        {p.segments.some((s) => !s.hasMedia) && p.processed && <span className="flex items-center gap-1 text-amber-400"><AlertTriangle size={10} /> missing media</span>}
                        {!p.processed && <span className="text-ink-300">not processed</span>}
                      </div>
                    </div>
                    <span className="text-2xs text-ink-400 hidden sm:block">{new Date(p.updatedAt).toLocaleDateString()}</span>
                    <IconBtn title={t('Delete')} onClick={() => setDeleteId(p.id)} className="opacity-60 group-hover:opacity-100 hover:!text-red-400"><Trash2 size={14} /></IconBtn>
                  </div>
                ))}
              </div>
            )}
        </section>
      </div>

      {bulkAsk && (
        <Modal title={`Delete ${picked.size} project${picked.size === 1 ? '' : 's'}?`} onClose={() => !deleting && setBulkAsk(false)}
          footer={<><Btn onClick={() => setBulkAsk(false)} disabled={deleting}>{t('Cancel')}</Btn><Btn variant="danger" onClick={deletePicked} disabled={deleting}>{deleting ? 'Deleting…' : t('Delete')}</Btn></>}>
          <p className="p-5 text-sm text-ink-300">This permanently deletes the selected projects and the media stored for them in the app (frees disk space). Your original files on disk are not touched.</p>
        </Modal>
      )}
      {deleteId && (
        <Modal title="Delete project?" onClose={() => setDeleteId(null)}
          footer={<><Btn onClick={() => setDeleteId(null)}>{t('Cancel')}</Btn><Btn variant="danger" onClick={() => { removeProject(deleteId); setDeleteId(null); }}>{t('Delete')}</Btn></>}>
          <p className="p-5 text-sm text-ink-300">This permanently deletes the project and the media stored for it in the app. Your original files on disk are not touched.</p>
        </Modal>
      )}
      {gallery && (
        <Modal title="Templates Gallery" onClose={() => setGallery(false)} wide>
          <div className="p-5">
            <p className="text-xs text-ink-400 mb-3">Hover a template to play it. Open a project → Template tab to add one at the playhead and edit its text, duration, easing and speed.</p>
            <div className="[&>div]:grid-cols-2 sm:[&>div]:grid-cols-3 lg:[&>div]:grid-cols-4"><TemplateGrid onPick={() => {}} /></div>
          </div>
        </Modal>
      )}
      {settingsOpen && <SettingsModal onClose={() => setSettingsOpen(false)} />}
      {showNew && <NewProjectModal onClose={() => setShowNew(false)} />}
      {wizard && <AutoEditWizard initialRecipe={wizard.recipe} onClose={() => setWizard(null)} />}
    </div>
  );
}

const ENGINE_NAME: Record<string, string> = { fast: 'Fast (AVX2)', proven: 'Classic (v1.7.3 build)', compat: 'Compatible (older CPUs)' };

/** One click shows whether the offline engine runs on this PC — and why not. */
function EngineTest() {
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<SelfTestResult | null | 'web'>(null);
  const run = async () => {
    setBusy(true);
    try { const r = await nativeSelfTest(); setRes(r || 'web'); }
    catch (e: any) { setRes({ ok: false, results: [], error: e?.message || String(e) }); }
    finally { setBusy(false); }
  };
  return (
    <div data-qa="engine-test" className="rounded border border-ink-700 bg-ink-900 p-2.5 space-y-1.5">
      <div className="flex items-center gap-2">
        <span className="text-xs text-ink-200 flex-1">Offline engine check</span>
        <Btn size="sm" variant="subtle" onClick={run} disabled={busy}>{busy ? 'Testing…' : 'Test offline engine'}</Btn>
      </div>
      {res === 'web' && <p className="text-2xs text-ink-400">The fast offline engine is part of the desktop app (this is the browser version).</p>}
      {res && res !== 'web' && (
        <div className="text-2xs space-y-0.5">
          {res.error && <p className="text-red-300">{res.error}</p>}
          {res.results.map((r) => (
            <p key={r.variant} className={r.ok ? 'text-emerald-300' : 'text-amber-300'}>
              {r.ok ? '✓' : '✗'} {ENGINE_NAME[r.variant] || r.variant}: {r.ok ? `works (${((r.ms || 0) / 1000).toFixed(1)} s)` : r.error}
            </p>
          ))}
          <p className="text-ink-400">{res.ok ? 'Transcription will use the working engine automatically.' : 'No engine build runs on this PC — the slower in-browser engine is used, or switch to Online above.'}{res.cpu ? ` CPU: ${res.cpu} (${res.cpus} threads).` : ''}</p>
        </div>
      )}
    </div>
  );
}

function SettingsModal({ onClose }: { onClose: () => void }) {
  const store = useStore();
  const s = store.settings || { draftsRootPath: '', username: '' };
  const [mode, setMode] = useState<'online' | 'offline'>(s.transcriptionMode || 'offline');
  const [key, setKey] = useState(s.groqApiKey || '');
  const [offset, setOffset] = useState(String(s.imageOffsetSec ?? 0));
  const [pexels, setPexels] = useState(s.pexelsKey || '');
  const [pixabay, setPixabay] = useState(s.pixabayKey || '');
  const [cards, setCards] = useState(!!s.textCardFallback);
  const save = async () => {
    await store.saveSettings({ ...s, transcriptionMode: mode, groqApiKey: key.trim(), imageOffsetSec: parseFloat(offset) || 0, pexelsKey: pexels.trim(), pixabayKey: pixabay.trim(), textCardFallback: cards });
    onClose();
  };
  return (
    <Modal title="Settings" onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn variant="primary" onClick={save}>Save</Btn></>}>
      <div className="p-5 space-y-4">
        <Select label="Transcription" value={mode} onChange={setMode}
          options={[{ value: 'offline', label: 'Offline (on this PC, free)' }, { value: 'online', label: 'Online (Groq Whisper, fast — needs free key)' }]} />
        {mode === 'online' && (
          <label className="block"><span className="block text-xs text-ink-200 mb-1">Groq API key (stored only on this PC)</span>
            <input className="nle-input font-mono" type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder="gsk_…" /></label>
        )}
        {mode === 'offline' && <EngineTest />}
        <label className="block"><span className="block text-xs text-ink-200 mb-1">Image timing offset (seconds earlier)</span>
          <input className="nle-input" type="number" step="0.1" value={offset} onChange={(e) => setOffset(e.target.value)} /></label>
        <div className="border-t border-ink-700 pt-4 space-y-3">
          <span className="nle-label">Free stock images (audio-only mode)</span>
          <label className="block"><span className="block text-xs text-ink-200 mb-1">Pexels API key — free at pexels.com/api</span>
            <input className="nle-input font-mono" type="password" value={pexels} onChange={(e) => setPexels(e.target.value)} placeholder="optional" /></label>
          <label className="block"><span className="block text-xs text-ink-200 mb-1">Pixabay API key — free at pixabay.com/api/docs</span>
            <input className="nle-input font-mono" type="password" value={pixabay} onChange={(e) => setPixabay(e.target.value)} placeholder="optional" /></label>
          <p className="text-2xs text-ink-400">Wikimedia Commons and Openverse work without a key. Keys are stored only on this PC.</p>
          <Toggle checked={cards} onChange={setCards} label="Text card when nothing is found" hint="Off = leave the segment empty (the previous image extends over it)" />
        </div>
        <p className="text-2xs text-ink-400">Export folder, recipes and caption presets are remembered automatically.</p>
      </div>
    </Modal>
  );
}
