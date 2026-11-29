import { ReactNode, useEffect, useRef } from 'react';
import { useStore } from '../store';

// ─── Labels: English / Urdu toggle ──────────────────────────────

const UR: Record<string, string> = {
  'Create from Audio (Auto)': 'آڈیو سے بنائیں (آٹو)',
  'Create from My Media': 'اپنی میڈیا سے بنائیں',
  'Templates Gallery': 'ٹیمپلیٹ گیلری',
  'My Projects': 'میرے پروجیکٹس',
  'One-Click Auto Edit': 'ایک کلک آٹو ایڈٹ',
  Recent: 'حالیہ',
  Recipes: 'ریسیپیز',
  Export: 'ایکسپورٹ',
  Undo: 'واپس',
  Redo: 'دوبارہ',
  Saved: 'محفوظ',
  'Saving…': 'محفوظ ہو رہا ہے…',
  Media: 'میڈیا',
  Script: 'اسکرپٹ',
  Style: 'اسٹائل',
  Template: 'ٹیمپلیٹ',
  Captions: 'کیپشن',
  Animation: 'اینیمیشن',
  Color: 'رنگ',
  Audio: 'آڈیو',
  Search: 'تلاش',
  'Add media': 'میڈیا شامل کریں',
  Process: 'پراسیس',
  Rebuild: 'دوبارہ بنائیں',
  Settings: 'سیٹنگز',
  Logs: 'لاگز',
  Video: 'ویڈیو',
  Music: 'موسیقی',
  SFX: 'ساؤنڈ',
  Projects: 'پروجیکٹس',
  Delete: 'حذف',
  Cancel: 'منسوخ',
  Create: 'بنائیں',
};

export function useT() {
  const { settings } = useStore();
  const ur = settings?.uiLang === 'ur';
  return (s: string) => (ur && UR[s]) || s;
}

// ─── Primitives ─────────────────────────────────────────────────

export function Btn({ children, onClick, variant = 'ghost', size = 'md', disabled, title, className = '', type = 'button', 'data-qa': qa }: {
  children: ReactNode; onClick?: () => void; variant?: 'primary' | 'ghost' | 'subtle' | 'danger'; size?: 'sm' | 'md' | 'lg';
  disabled?: boolean; title?: string; className?: string; type?: 'button' | 'submit'; 'data-qa'?: string;
}) {
  const v = {
    primary: 'bg-accent hover:bg-accent-hover text-white',
    ghost: 'text-ink-200 hover:text-white hover:bg-ink-700',
    subtle: 'bg-ink-700 hover:bg-ink-600 text-ink-100 border border-ink-600',
    danger: 'bg-red-600/90 hover:bg-red-500 text-white',
  }[variant];
  const sz = { sm: 'text-xs px-2 py-1 gap-1', md: 'text-sm px-3 py-1.5 gap-1.5', lg: 'text-sm px-4 py-2.5 gap-2' }[size];
  return (
    <button type={type} title={title} disabled={disabled} onClick={onClick} data-qa={qa}
      className={`inline-flex items-center justify-center rounded-md font-medium transition-colors disabled:opacity-40 disabled:pointer-events-none ${v} ${sz} ${className}`}>
      {children}
    </button>
  );
}

export function IconBtn({ children, onClick, title, active, disabled, className = '' }: { children: ReactNode; onClick?: () => void; title: string; active?: boolean; disabled?: boolean; className?: string }) {
  return (
    <button type="button" title={title} aria-label={title} disabled={disabled} onClick={(e) => { e.stopPropagation(); onClick?.(); }}
      className={`w-8 h-8 inline-flex items-center justify-center rounded-md transition-colors disabled:opacity-30 disabled:pointer-events-none ${active ? 'bg-accent-soft text-accent' : 'text-ink-300 hover:text-white hover:bg-ink-700'} ${className}`}>
      {children}
    </button>
  );
}

export function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <div className="border-b border-ink-700 px-3 py-3">
      <div className="flex items-center justify-between mb-2">
        <h4 className="nle-label">{title}</h4>
        {right}
      </div>
      <div className="space-y-2.5">{children}</div>
    </div>
  );
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
      <span className="min-w-0">
        <span className="block text-sm text-ink-100">{label}</span>
        {hint && <span className="block text-2xs text-ink-400">{hint}</span>}
      </span>
      <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
        className={`relative shrink-0 w-9 h-5 rounded-full transition-colors ${checked ? 'bg-accent' : 'bg-ink-600'}`}>
        <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${checked ? 'left-[18px]' : 'left-0.5'}`} />
      </button>
    </label>
  );
}

export function Slider({ label, value, min, max, step = 0.01, onChange, format, disabled }: {
  label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; format?: (v: number) => string; disabled?: boolean;
}) {
  return (
    <div className={disabled ? 'opacity-40 pointer-events-none' : ''}>
      <div className="flex items-center justify-between mb-1">
        <span className="text-xs text-ink-200">{label}</span>
        <span className="text-2xs font-mono text-ink-300">{format ? format(value) : value.toFixed(2)}</span>
      </div>
      <input type="range" className="nle-range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(parseFloat(e.target.value))} />
    </div>
  );
}

export function Select<T extends string>({ label, value, options, onChange }: { label?: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <label className="block">
      {label && <span className="block text-xs text-ink-200 mb-1">{label}</span>}
      <select className="nle-input" value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

export function Segmented<T extends string>({ value, options, onChange, size = 'md' }: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; size?: 'sm' | 'md' }) {
  return (
    <div className="inline-flex bg-ink-950 border border-ink-600 rounded-md p-0.5 gap-0.5">
      {options.map((o) => (
        <button key={o.value} type="button" onClick={() => onChange(o.value)}
          className={`rounded ${size === 'sm' ? 'text-2xs px-1.5 py-0.5' : 'text-xs px-2.5 py-1'} font-medium transition-colors ${value === o.value ? 'bg-ink-600 text-white' : 'text-ink-300 hover:text-white'}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Modal({ title, onClose, children, footer, wide }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onMouseDown={onClose}>
      <div onMouseDown={(e) => e.stopPropagation()}
        className={`bg-ink-850 border border-ink-600 rounded-xl w-full ${wide ? 'max-w-5xl' : 'max-w-xl'} max-h-[90vh] flex flex-col shadow-2xl`}>
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-ink-700">
          <h2 className="text-base font-semibold text-white">{title}</h2>
          <button onClick={onClose} className="text-ink-300 hover:text-white text-xl leading-none" aria-label="Close">×</button>
        </div>
        <div className="flex-1 overflow-y-auto">{children}</div>
        {footer && <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-ink-700">{footer}</div>}
      </div>
    </div>
  );
}

/** Canvas that animates only while hovered (low-end PC friendly). */
export function HoverCanvas({ w, h, draw, className = '', still = 0.55, loop = 3 }: { w: number; h: number; draw: (ctx: CanvasRenderingContext2D, t: number) => void; className?: string; still?: number; loop?: number }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const raf = useRef(0);
  const drawRef = useRef(draw);
  drawRef.current = draw;
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext('2d');
    if (ctx) drawRef.current(ctx, still * loop);
  }, [still, loop, w, h]);
  const start = () => {
    const c = ref.current;
    const ctx = c?.getContext('2d');
    if (!ctx) return;
    const t0 = performance.now();
    const tick = () => { drawRef.current(ctx, ((performance.now() - t0) / 1000) % loop); raf.current = requestAnimationFrame(tick); };
    raf.current = requestAnimationFrame(tick);
  };
  const stop = () => {
    cancelAnimationFrame(raf.current);
    const ctx = ref.current?.getContext('2d');
    if (ctx) drawRef.current(ctx, still * loop);
  };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  return <canvas ref={ref} width={w} height={h} onMouseEnter={start} onMouseLeave={stop} className={className} />;
}

export function fmtTime(s: number): string {
  if (!isFinite(s) || s < 0) s = 0;
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${String(sec).padStart(2, '0')}`;
}

export function fmtTimecode(s: number, fps = 30): string {
  if (!isFinite(s) || s < 0) s = 0;
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = Math.floor(s % 60), f = Math.floor((s % 1) * fps);
  return `${h > 0 ? String(h).padStart(2, '0') + ':' : ''}${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}:${String(f).padStart(2, '0')}`;
}

export function downloadText(name: string, text: string, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function pickFiles(accept: string, multiple = true): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = accept; input.multiple = multiple;
    input.onchange = () => resolve(Array.from(input.files || []));
    input.click();
  });
}
