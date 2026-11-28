import { MediaItem } from '../types';

/**
 * Files whose names have no segment number (e.g. "ChatGPT Image….png",
 * "image (3).png") are not dropped: they are used in file-name order, spread
 * evenly over the segments that have no numbered media. Numbered files are
 * never moved and timings are untouched — this only fills empty segments.
 * Returns the names that were placed.
 */
export function placeUnnumbered(items: MediaItem[], segmentIndexes: number[]): string[] {
  const loose = items.filter((it) => it.unnumbered)
    .sort((a, b) => (a.handlePath || a.name).localeCompare(b.handlePath || b.name, undefined, { numeric: true, sensitivity: 'base' }));
  if (!loose.length) return [];
  const taken = new Set(items.filter((it) => !it.unnumbered).map((it) => it.segment));
  const empty = [...segmentIndexes].sort((a, b) => a - b).filter((i) => !taken.has(i));
  if (!empty.length) { for (const it of loose) it.segment = 0; return []; }
  const U = loose.length, S = empty.length;
  loose.forEach((it, k) => {
    it.segment = empty[Math.min(S - 1, Math.floor((k * S) / U))];
    it.subIndex = 1000 + k; // after any numbered sub-items, keeps name order inside a segment
  });
  return loose.map((it) => it.name);
}
