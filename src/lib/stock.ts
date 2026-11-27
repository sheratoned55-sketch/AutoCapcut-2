// Free stock media for audio-only projects: Pexels, Pixabay (your own free
// keys, stored only on this PC), Wikimedia Commons and Openverse (no key).
// Each result keeps its source, licence and page URL for attribution.
import { MediaSource } from '../types';

export interface StockResult {
  provider: string;
  fileUrl: string;
  pageUrl: string;
  license: string;
  author?: string;
  width?: number;
  height?: number;
}

export interface StockKeys { pexelsKey?: string; pixabayKey?: string }

type Fetcher = (url: string, headers?: Record<string, string>, as?: 'json' | 'blob') => Promise<any>;

/** Network: desktop app goes through the main process (no CORS); browser uses fetch. */
export const netFetch: Fetcher = async (url, headers = {}, as = 'json') => {
  const bridge = (globalThis as any).autocapcut;
  if (bridge?.netFetch) {
    const r = await bridge.netFetch(url, headers, as === 'blob' ? 'buffer' : 'json');
    if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), { status: r.status });
    return as === 'blob' ? new Blob([r.data], { type: r.contentType || 'image/jpeg' }) : r.data;
  }
  const res = await fetch(url, { headers });
  if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
  return as === 'blob' ? res.blob() : res.json();
};

const stripHtml = (s?: string) => (s || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

async function pexels(q: string, key: string, f: Fetcher): Promise<StockResult[]> {
  const j = await f(`https://api.pexels.com/v1/search?query=${encodeURIComponent(q)}&per_page=12&orientation=landscape`, { Authorization: key });
  return (j.photos || []).map((p: any) => ({
    provider: 'Pexels', fileUrl: p.src?.large2x || p.src?.large || p.src?.original, pageUrl: p.url,
    license: 'Pexels License (free to use)', author: p.photographer, width: p.width, height: p.height,
  }));
}

async function pixabay(q: string, key: string, f: Fetcher): Promise<StockResult[]> {
  const j = await f(`https://pixabay.com/api/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(q)}&image_type=photo&orientation=horizontal&safesearch=true&per_page=12`);
  return (j.hits || []).map((h: any) => ({
    provider: 'Pixabay', fileUrl: h.largeImageURL || h.webformatURL, pageUrl: h.pageURL,
    license: 'Pixabay Content License (free to use)', author: h.user, width: h.imageWidth, height: h.imageHeight,
  }));
}

async function wikimedia(q: string, f: Fetcher): Promise<StockResult[]> {
  const url = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=6'
    + `&gsrsearch=${encodeURIComponent(q + ' filetype:bitmap')}&gsrlimit=12&prop=imageinfo&iiprop=url|extmetadata|size|mime&iiurlwidth=1920`;
  const j = await f(url);
  const pages = Object.values(j.query?.pages || {}) as any[];
  pages.sort((a, b) => (a.index || 0) - (b.index || 0));
  return pages.map((p) => {
    const ii = p.imageinfo?.[0] || {};
    const md = ii.extmetadata || {};
    return {
      provider: 'Wikimedia Commons', fileUrl: ii.thumburl || ii.url, pageUrl: ii.descriptionurl,
      license: stripHtml(md.LicenseShortName?.value) || 'See source page', author: stripHtml(md.Artist?.value), width: ii.width, height: ii.height,
      mime: ii.mime,
    };
  }).filter((r: any) => r.fileUrl && /jpe?g|png|webp/i.test(r.mime || r.fileUrl) && (r.width || 1000) >= 640);
}

async function openverse(q: string, f: Fetcher): Promise<StockResult[]> {
  const j = await f(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&page_size=12&mature=false`);
  return (j.results || []).map((r: any) => ({
    provider: 'Openverse', fileUrl: r.url, pageUrl: r.foreign_landing_url || r.url,
    license: `CC ${String(r.license || '').toUpperCase()} ${r.license_version || ''}`.trim(), author: r.creator, width: r.width, height: r.height,
  })).filter((r: StockResult) => (r.width || 1000) >= 640);
}

export const PROVIDERS = ['Pexels', 'Pixabay', 'Wikimedia Commons', 'Openverse'] as const;

/** Throttled / failing providers are skipped for a while instead of slowing every segment. */
const cooldown = new Map<string, number>();
/** Polite pacing per provider (ms between requests) — stays well inside free-tier limits. */
const PACE: Record<string, number> = { Pexels: 400, Pixabay: 700, 'Wikimedia Commons': 1100, Openverse: 3500 };
const nextSlot = new Map<string, number>();
async function paced<T>(name: string, run: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const at = Math.max(now, nextSlot.get(name) || 0);
  nextSlot.set(name, at + (PACE[name] || 500));
  if (at > now) await new Promise((r) => setTimeout(r, at - now));
  return run();
}
const cache = new Map<string, StockResult[]>();

/**
 * Search providers in priority order (Pexels → Pixabay → Wikimedia Commons →
 * Openverse) and stop at the first one with usable images. Never throws.
 */
export async function searchStock(query: string, keys: StockKeys, f: Fetcher = netFetch, exclude?: Set<string>): Promise<StockResult[]> {
  const jobs: [string, () => Promise<StockResult[]>][] = [];
  if (keys.pexelsKey) jobs.push(['Pexels', () => pexels(query, keys.pexelsKey!, f)]);
  if (keys.pixabayKey) jobs.push(['Pixabay', () => pixabay(query, keys.pixabayKey!, f)]);
  jobs.push(['Wikimedia Commons', () => wikimedia(query, f)]);
  jobs.push(['Openverse', () => openverse(query, f)]);
  for (const [name, run] of jobs) {
    if ((cooldown.get(name) || 0) > Date.now()) continue;
    const key = `${name}|${query.toLowerCase()}`;
    let list = cache.get(key);
    if (!list) {
      try {
        list = await paced(name, run);
        cache.set(key, list);
        if (cache.size > 500) cache.delete(cache.keys().next().value as string);
      } catch (e: any) {
        if (e?.status === 429 || e?.status === 401 || e?.status === 403) cooldown.set(name, Date.now() + 10 * 60_000);
        continue;
      }
    }
    const usable = exclude ? list.filter((r) => !exclude.has(r.fileUrl)) : list;
    if (usable.length) return usable;
  }
  return [];
}

/** For tests: forget cooldowns/caches. */
export function resetStockState() { cooldown.clear(); cache.clear(); nextSlot.clear(); }

export async function downloadStock(r: StockResult, f: Fetcher = netFetch): Promise<Blob> {
  const b: Blob = await f(r.fileUrl, {}, 'blob');
  if (!b || b.size < 2000) throw new Error('empty image');
  return b;
}

export function toMediaSource(r: StockResult, query: string): MediaSource {
  return { provider: r.provider, license: r.license, url: r.pageUrl, author: r.author, query, fileUrl: r.fileUrl };
}

/** Queries to try for a segment, most specific first. */
export function queriesFor(keywords: string[]): string[] {
  const k = keywords.filter(Boolean);
  const qs: string[] = [];
  if (k.length >= 2) qs.push(k.slice(0, 2).join(' '));
  if (k.length >= 1) qs.push(k[0]);
  if (k.length >= 3) qs.push(k[1] + ' ' + k[2]);
  return [...new Set(qs)];
}
