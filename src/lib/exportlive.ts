// Live export progress, kept OUT of the app store: only the progress overlay
// listens, so a progress update no longer re-renders the whole editor (which,
// on a long project, used to block the thread that feeds the encoder).
import { useSyncExternalStore } from 'react';

let cur = { progress: 0, message: '' };
const subs = new Set<() => void>();

export const exportLive = {
  set(progress: number, message: string) { cur = { progress, message }; subs.forEach((f) => f()); },
  get: () => cur,
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
};

export function useExportLive() {
  return useSyncExternalStore(exportLive.subscribe, exportLive.get);
}
