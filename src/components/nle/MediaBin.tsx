import { useMemo, useState } from 'react';
import { Search, Plus, RefreshCw, Trash2, Upload, AlertTriangle, Film as FilmIcon, Loader2, ImageDown, ExternalLink, Type } from 'lucide-react';
import { useStore } from '../../store';
import { parseMediaName } from '../../lib/matching';
import { VISUAL_DESIGNS } from '../../lib/visuals';
import { ACCEPT_MEDIA } from '../../lib/convert';
import { useImageUrls } from '../EditorScreen';
import { usePlayhead } from './playhead';
import { Btn, IconBtn, pickFiles, useT } from '../ui';

/**
 * Left panel: every segment's media as thumbnails. Lets the user replace a
 * segment's media with their own file, remove it (the existing extend-previous
 * rule then covers the gap) or regenerate an in-app visual.
 */
export function MediaBin({ selectedMediaId, onSelectMedia }: { selectedMediaId?: string; onSelectMedia: (id?: string) => void }) {
  const store = useStore();
  const t = useT();
  const project = store.currentProject!;
  const ph = usePlayhead();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'all' | 'missing' | 'auto' | 'mine'>('all');
  const [busySeg, setBusySeg] = useState<number | null>(null);
  const [selSeg, setSelSeg] = useState<number | null>(null);
  const [customQ, setCustomQ] = useState('');
  const [dropSeg, setDropSeg] = useState<number | null>(null);
  const [binDrop, setBinDrop] = useState(false);
  const hasFiles = (e: React.DragEvent) => Array.from(e.dataTransfer.types || []).includes('Files');
  const imageUrls = useImageUrls(project, project.clips);

  const segs = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return project.segments.filter((s) => {
      if (filter === 'missing' && s.hasMedia) return false;
      if (filter === 'auto' && !s.matchedMedia.some((m) => m.generated || m.source)) return false;
      if (filter === 'mine' && !s.matchedMedia.some((m) => !m.generated && !m.source)) return false;
      if (!ql) return true;
      return s.text.toLowerCase().includes(ql) || String(s.index) === ql || s.matchedMedia.some((m) => m.name.toLowerCase().includes(ql) || m.generated?.keywords.join(' ').toLowerCase().includes(ql) || m.source?.query?.toLowerCase().includes(ql) || m.source?.provider.toLowerCase().includes(ql));
    });
  }, [project.segments, q, filter]);

  const missing = project.segments.filter((s) => !s.hasMedia).length;
  const selected = project.segments.find((s) => s.index === selSeg) || null;

  const run = async (seg: number, fn: () => Promise<void>) => {
    setBusySeg(seg);
    try { await fn(); } catch (e: any) { store.addLog(e.message, 'error'); } finally { setBusySeg(null); }
  };

  // "Add media": numbered files go to their segment; others to the selected segment.
  const addMedia = async () => assignFiles(await pickFiles(ACCEPT_MEDIA));
  const assignFiles = async (files: File[]) => {
    if (!files.length) return;
    setBusySeg(-2);
    try { await assignInner(files); } finally { setBusySeg(null); }
  };
  const assignInner = async (files: File[]) => {
    const byNum = new Map<number, File[]>();
    const loose: File[] = [];
    for (const f of files) {
      const p = parseMediaName(f.name);
      if (p && project.segments.some((s) => s.index === p.segment)) byNum.set(p.segment, [...(byNum.get(p.segment) || []), f]);
      else loose.push(f);
    }
    if (loose.length && selSeg) byNum.set(selSeg, [...(byNum.get(selSeg) || []), ...loose]);
    else if (loose.length) store.addLog(`${loose.length} file(s) not numbered — select a segment first, or drop them onto a segment.`, 'warn');
    for (const [seg, fs] of byNum) await store.setSegmentOwnMedia(seg, fs, 'append');
  };

  const segStart = (idx: number) => project.segments.find((s) => s.index === idx)?.startTime ?? 0;

  return (
    <div className={`h-full flex flex-col min-h-0 bg-ink-850 ${binDrop ? 'ring-2 ring-inset ring-accent' : ''}`}
      onDragOver={(e) => { if (hasFiles(e)) { e.preventDefault(); setBinDrop(true); } }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setBinDrop(false); }}
      onDrop={(e) => { if (!hasFiles(e)) return; e.preventDefault(); setBinDrop(false); assignFiles(Array.from(e.dataTransfer.files)); }}>
      <div className="flex items-center justify-between px-3 h-9 border-b border-ink-700 shrink-0">
        <span className="nle-label">{t('Media')}</span>
        <div className="flex items-center gap-0.5">
          <IconBtn title={t('Add media')} onClick={addMedia} disabled={!project.segments.length}><Plus size={15} /></IconBtn>
        </div>
      </div>
      <ScanReportBox />
      <div className="p-2 space-y-2 border-b border-ink-700 shrink-0">
        <div className="relative">
          <Search size={13} className="absolute left-2 top-1/2 -translate-y-1/2 text-ink-400" />
          <input className="nle-input pl-7 py-1 text-xs" placeholder={`${t('Search')} segments, keywords…`} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="flex gap-1 flex-wrap">
          {([['all', 'All'], ['missing', `Missing${missing ? ` (${missing})` : ''}`], ['auto', 'Auto'], ['mine', 'Mine']] as const).map(([v, l]) => (
            <button key={v} onClick={() => setFilter(v)}
              className={`text-2xs px-2 py-0.5 rounded-full border ${filter === v ? 'border-accent text-white bg-accent-soft' : 'border-ink-600 text-ink-300 hover:text-white'}`}>{l}</button>
          ))}
        </div>
        {missing > 0 && project.processed && (
          <Btn size="sm" variant="subtle" className="w-full" onClick={() => run(-1, async () => { await store.fillMissingWithStock(); })} disabled={busySeg !== null}>
            {busySeg === -1 ? <Loader2 size={12} className="animate-spin" /> : <ImageDown size={12} />} Find free images for {missing} empty segment{missing > 1 ? 's' : ''}
          </Btn>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-2">
        {!project.segments.length ? (
          <p className="text-xs text-ink-400 p-2 leading-relaxed">No segments yet. Paste your script in the <b className="text-ink-200">Script</b> tab and press Process — or use <b className="text-ink-200">Auto build</b> for audio-only projects.</p>
        ) : (
          <div className="grid grid-cols-2 gap-1.5">
            {segs.map((s) => {
              const m = s.matchedMedia[0];
              const url = m ? imageUrls.get(m.id) : undefined;
              const isSel = selSeg === s.index || (!!m && selectedMediaId === m.id);
              return (
                <button key={s.id} title={`${s.text}\n\nDrop a file here to replace (hold Shift to add)`} data-qa="seg-tile"
                  onClick={() => { setSelSeg(s.index); onSelectMedia(m?.id); ph.seek(segStart(s.index) + 0.001); }}
                  onDragOver={(e) => { if (hasFiles(e)) { e.preventDefault(); e.stopPropagation(); setDropSeg(s.index); } }}
                  onDragLeave={() => setDropSeg(null)}
                  onDrop={(e) => {
                    if (!hasFiles(e)) return;
                    e.preventDefault(); e.stopPropagation(); setDropSeg(null); setBinDrop(false);
                    const files = Array.from(e.dataTransfer.files);
                    run(s.index, () => store.setSegmentOwnMedia(s.index, files, e.shiftKey ? 'append' : 'replace'));
                  }}
                  className={`group relative aspect-video rounded overflow-hidden border text-left ${dropSeg === s.index ? 'border-accent ring-2 ring-accent' : isSel ? 'border-accent ring-1 ring-accent' : 'border-ink-600 hover:border-ink-400'} bg-ink-950`}>
                  {url ? <img src={url} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
                    : m?.kind === 'video' ? <div className="absolute inset-0 flex items-center justify-center text-sky-300"><FilmIcon size={18} /></div>
                    : <div className="absolute inset-0 flex items-center justify-center text-amber-400/80"><AlertTriangle size={16} /></div>}
                  <span className="absolute left-1 top-1 text-2xs font-bold text-white bg-black/70 rounded px-1">{s.index}</span>
                  {m?.source && <span className="absolute left-1 bottom-1 text-2xs text-white bg-black/75 rounded px-1">Free • {m.source.provider.replace(' Commons', '')}</span>}
                  {m?.generated && <span className="absolute right-1 top-1 text-2xs text-white bg-accent/85 rounded px-1">Card</span>}
                  {m && !m.generated && !m.source && <span className="absolute right-1 top-1 text-2xs text-white bg-emerald-700/85 rounded px-1">Mine</span>}
                  {s.matchedMedia.length > 1 && <span className="absolute right-1 bottom-1 text-2xs text-white bg-black/70 rounded px-1">+{s.matchedMedia.length - 1}</span>}
                  {busySeg === s.index && <div className="absolute inset-0 bg-black/60 flex items-center justify-center"><Loader2 size={16} className="animate-spin text-white" /></div>}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {selected && (
        <div className="border-t border-ink-700 p-2.5 space-y-2 shrink-0 bg-ink-800">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-white">Segment {selected.index}</span>
            <span className="text-2xs text-ink-400 font-mono">{(selected.endTime - selected.startTime).toFixed(2)}s</span>
          </div>
          <p className="text-2xs text-ink-300 line-clamp-3 leading-snug">{selected.text || <i>(no text)</i>}</p>
          {selected.matchedMedia[0]?.source && (() => {
            const src = selected.matchedMedia[0].source!;
            return (
              <div className="text-2xs text-ink-300 bg-ink-900 border border-ink-600 rounded px-2 py-1.5 space-y-0.5">
                <div className="flex items-center gap-1"><span className="text-white font-medium">Free • {src.provider}</span>
                  <button className="ml-auto text-accent hover:text-accent-hover" title="Open source page" onClick={() => window.open(src.url, '_blank')}><ExternalLink size={11} /></button></div>
                <div>{src.license}{src.author ? ` · ${src.author}` : ''}</div>
                {src.query && <div className="text-ink-400">search: “{src.query}”</div>}
              </div>
            );
          })()}
          <div className="flex gap-1">
            <input className="nle-input py-1 text-xs" placeholder="Custom search (optional)" value={customQ} onChange={(e) => setCustomQ(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') run(selected.index, async () => { await store.refetchSegment(selected.index, customQ); }); }} />
            <Btn size="sm" variant="primary" title="Find another free image for this segment" disabled={busySeg !== null}
              onClick={() => run(selected.index, async () => { await store.refetchSegment(selected.index, customQ); })}>
              <RefreshCw size={12} /> Re-fetch
            </Btn>
          </div>
          <div className="grid grid-cols-2 gap-1">
            <Btn size="sm" variant="subtle" title="Replace this segment's media with your own file(s) — any image/video format" disabled={busySeg !== null}
              onClick={async () => { const f = await pickFiles(ACCEPT_MEDIA); if (f.length) run(selected.index, () => store.setSegmentOwnMedia(selected.index, f, 'replace')); }}>
              <Upload size={12} /> Replace
            </Btn>
            <Btn size="sm" variant="subtle" title="Add more images/videos to this segment (they share its time)" disabled={busySeg !== null}
              onClick={async () => { const f = await pickFiles(ACCEPT_MEDIA); if (f.length) run(selected.index, () => store.setSegmentOwnMedia(selected.index, f, 'append')); }}>
              <Plus size={12} /> Add more
            </Btn>
            <Btn size="sm" variant="subtle" title="Delete this segment's media and use a matching free video clip instead (same time)" disabled={busySeg !== null}
              onClick={() => run(selected.index, async () => { await store.replaceMedia(selected.matchedMedia.length ? selected.matchedMedia.map((m) => ({ segIndex: selected.index, mediaId: m.id })).slice(0, 1) : [{ segIndex: selected.index, mediaId: '' }], 'video'); })}>
              <FilmIcon size={12} /> New video
            </Btn>
            <Btn size="sm" variant="subtle" title="Simple text card from the segment's keywords (no AI, no GPU)" disabled={busySeg !== null}
              onClick={() => run(selected.index, () => store.regenerateVisual(selected.index))}>
              <Type size={12} /> Text card
            </Btn>
            <Btn size="sm" variant="subtle" title="Remove (previous image extends over this segment)" disabled={busySeg !== null || !selected.matchedMedia.length}
              onClick={() => run(selected.index, async () => { for (const m of selected.matchedMedia) await store.removeSegmentMedia(selected.index, m.id); })}>
              <Trash2 size={12} /> Clear
            </Btn>
          </div>
          {selected.matchedMedia.length > 1 && (
            <div className="space-y-0.5">
              {selected.matchedMedia.map((m) => (
                <div key={m.id} className="flex items-center gap-1 text-2xs text-ink-300">
                  <span className="truncate flex-1">{m.kind === 'video' ? '🎬' : '🖼'} {m.name}</span>
                  <button className="text-ink-400 hover:text-red-400" title="Remove this file" onClick={() => run(selected.index, () => store.removeSegmentMedia(selected.index, m.id))}><Trash2 size={10} /></button>
                </div>
              ))}
            </div>
          )}
          <p className="text-2xs text-ink-500">Tip: drag files from your PC onto any segment — drop replaces, Shift+drop adds.</p>
        </div>
      )}
    </div>
  );
}

/** What the last media-folder scan found and skipped — so images never vanish silently. */
function ScanReportBox() {
  const store = useStore();
  const r = store.scanReport;
  const p = store.currentProject!;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const hasFolders = !!(p.folders.imagesHandleId || p.folders.videosHandleId || p.folders.imagesBlobIds?.length || p.folders.videosBlobIds?.length);
  if (!hasFolders) return null;
  const skipped = r ? r.unnumbered.length + r.unsupported.length + r.noSegment.length + (r.convertFailed?.length || 0) : 0;
  const bad = !!r && (r.denied.length > 0 || skipped > 0 || r.images + r.videos === 0);
  const rescan = async () => { setBusy(true); try { await store.rescanMedia(); setOpen(true); } finally { setBusy(false); } };
  return (
    <div data-qa="scan-report" className={`mx-2 mt-2 rounded border px-2 py-1.5 text-2xs ${bad ? 'border-amber-500/50 bg-amber-500/10 text-amber-200' : 'border-ink-600 bg-ink-900 text-ink-300'}`}>
      <div className="flex items-center gap-1.5">
        <span className="flex-1">
          {!r ? 'Media folder not scanned yet.' : r.denied.length ? `No access to ${r.denied.join(', ')}.` : `${r.images} image${r.images === 1 ? '' : 's'}, ${r.videos} video${r.videos === 1 ? '' : 's'} found${skipped ? ` · ${skipped} skipped` : ''}.`}
        </span>
        {r && (skipped > 0 || r.denied.length > 0 || (r.converted?.length || 0) > 0 || (r.ordered?.length || 0) > 0) && <button className="underline hover:text-white" onClick={() => setOpen(!open)}>{open ? 'hide' : 'why?'}</button>}
        <button className="underline hover:text-white disabled:opacity-50" disabled={busy} onClick={rescan}>{busy ? 'scanning…' : 'scan again'}</button>
      </div>
      {open && r && (
        <div className="mt-1.5 space-y-1.5 text-ink-200">
          {r.denied.length > 0 && <p>Click <b>Reconnect</b> in the top bar (or “scan again”) and allow access to the folder.</p>}
          {(r.ordered?.length || 0) > 0 && <div><b>Used in name order ({r.ordered!.length})</b> — no number in the name, so they fill the empty segments in file-name order. Rename like <code>1.jpg</code>, <code>2.jpg</code> to choose exactly:<div className="text-ink-400 break-all">{r.ordered!.slice(0, 12).join(', ')}{r.ordered!.length > 12 ? ` … +${r.ordered!.length - 12}` : ''}</div></div>}
          {r.unnumbered.length > 0 && <div><b>Not used ({r.unnumbered.length})</b> — no number in the name and every segment already has media. Rename like <code>1.jpg</code>, <code>2.jpg</code>, <code>3-1.jpg</code> to place them:<div className="text-ink-400 break-all">{r.unnumbered.slice(0, 12).join(', ')}{r.unnumbered.length > 12 ? ` … +${r.unnumbered.length - 12}` : ''}</div></div>}
          {r.unsupported.length > 0 && <div><b>Not an image/video ({r.unsupported.length})</b> — these files aren't pictures or videos:<div className="text-ink-400 break-all">{r.unsupported.slice(0, 12).join(', ')}{r.unsupported.length > 12 ? ` … +${r.unsupported.length - 12}` : ''}</div></div>}
          {(r.converted?.length || 0) > 0 && <div><b>Converted to a playable format ({r.converted!.length})</b> — e.g. HEIC, TIFF, AVI, MKV, H.265:<div className="text-ink-400 break-all">{r.converted!.slice(0, 12).join(', ')}</div></div>}
          {(r.convertFailed?.length || 0) > 0 && <div><b>Could not convert ({r.convertFailed!.length})</b> — file damaged, or open the desktop app (it has the converter):<div className="text-ink-400 break-all">{r.convertFailed!.slice(0, 12).join(', ')}</div></div>}
          {r.noSegment.length > 0 && <div><b>Number higher than your segments ({r.noSegment.length})</b> — add more script segments or renumber:<div className="text-ink-400 break-all">{r.noSegment.slice(0, 12).join(', ')}{r.noSegment.length > 12 ? ` … +${r.noSegment.length - 12}` : ''}</div></div>}
          <p className="text-ink-400">After fixing names, press Process (or Rebuild) again.</p>
        </div>
      )}
    </div>
  );
}
