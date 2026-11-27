import { createContext, ReactNode, useContext, useEffect, useRef, useState } from 'react';

// Playhead bus: the monitor owns playback and publishes the time; timeline &
// friends subscribe without re-rendering the whole editor at 60fps.

type Listener = (t: number, playing: boolean) => void;

export interface Playhead {
  get: () => number;
  playing: () => boolean;
  publish: (t: number, playing: boolean) => void;
  subscribe: (fn: Listener) => () => void;
  /** set by the monitor */
  seek: (t: number) => void;
  toggle: () => void;
  bind: (impl: { seek: (t: number) => void; toggle: () => void }) => void;
}

function createPlayhead(): Playhead {
  let time = 0, isPlaying = false;
  const listeners = new Set<Listener>();
  let impl: { seek: (t: number) => void; toggle: () => void } | null = null;
  return {
    get: () => time,
    playing: () => isPlaying,
    publish: (t, p) => { time = t; isPlaying = p; listeners.forEach((l) => l(t, p)); },
    subscribe: (fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; },
    seek: (t) => { if (impl) impl.seek(t); else { time = t; listeners.forEach((l) => l(t, isPlaying)); } },
    toggle: () => impl?.toggle(),
    bind: (i) => { impl = i; },
  };
}

const Ctx = createContext<Playhead | null>(null);

export function PlayheadProvider({ children }: { children: ReactNode }) {
  const ref = useRef<Playhead | null>(null);
  if (!ref.current) ref.current = createPlayhead();
  return <Ctx.Provider value={ref.current}>{children}</Ctx.Provider>;
}

export function usePlayhead(): Playhead {
  const p = useContext(Ctx);
  if (!p) throw new Error('usePlayhead outside provider');
  return p;
}

/** Re-render at most `fps` times a second with the current time. */
export function usePlayheadTime(fps = 10): [number, boolean] {
  const ph = usePlayhead();
  const [state, setState] = useState<[number, boolean]>([ph.get(), ph.playing()]);
  useEffect(() => {
    let last = 0;
    return ph.subscribe((t, p) => {
      const now = performance.now();
      if (now - last > 1000 / fps || !p) { last = now; setState([t, p]); }
    });
  }, [ph, fps]);
  return state;
}
