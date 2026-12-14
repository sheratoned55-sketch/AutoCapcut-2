// Pictures drawn through a css filter (sepia photo cards, grey archive shots,
// blurred backdrops) are filtered once and the result is reused on every
// following frame. A filter set on the frame canvas makes the browser run the
// filter over the whole picture again for each frame — 20 to 90 ms per 1080p
// frame when drawing in software (export workers) — while the picture itself
// never changes during a template.
//
// Colour filters (sepia, grayscale, contrast, brightness, saturate, hue-rotate,
// invert, opacity) work on each pixel alone, so they are applied once at the
// picture's own size and the filtered copy is scaled like the original.
// A blur depends on the drawn size, so it is cached at the size it is drawn
// in frame pixels, and only once the same size has been asked for twice
// (a picture that zooms every frame keeps the direct path).
// Video frames are never cached: their pixels change.

type Canvas = OffscreenCanvas | HTMLCanvasElement;
type C2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

const POINTWISE = /^\s*(?:(?:sepia|grayscale|contrast|brightness|saturate|hue-rotate|invert|opacity)\([^()]*\)\s*)+$/;
const MAX_ENTRIES = 3;
const cache = new WeakMap<object, Map<string, Canvas>>();
const lastAsk = new WeakMap<object, string>();

const newCanvas = (w: number, h: number): Canvas =>
  typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });

/** Only still pictures: bitmaps and loaded <img> elements. */
function still(src: CanvasImageSource): boolean {
  if (typeof ImageBitmap !== 'undefined' && src instanceof ImageBitmap) return src.width > 0;
  if (typeof HTMLImageElement !== 'undefined' && src instanceof HTMLImageElement) return src.complete && src.naturalWidth > 0;
  return false;
}

function sizeOf(src: CanvasImageSource): [number, number] {
  const a = src as { naturalWidth?: number; naturalHeight?: number; width?: number; height?: number };
  return [a.naturalWidth || (a.width as number) || 0, a.naturalHeight || (a.height as number) || 0];
}

function put(src: object, key: string, c: Canvas) {
  let m = cache.get(src);
  if (!m) { m = new Map(); cache.set(src, m); }
  if (m.size >= MAX_ENTRIES) { const first = m.keys().next().value; if (first !== undefined) m.delete(first); }
  m.set(key, c);
}

function filteredCopy(src: CanvasImageSource, filter: string, w: number, h: number): Canvas | null {
  if (w < 1 || h < 1 || w * h > 4096 * 4096) return null;
  const c = newCanvas(w, h);
  const g = (c as HTMLCanvasElement).getContext('2d') as C2D | null;
  if (!g) return null;
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  (g as { filter: string }).filter = filter;
  g.drawImage(src, 0, 0, w, h);
  return c;
}

/**
 * drawImage(src, dx, dy, dw, dh) through the css `filter`, using a cached
 * filtered copy when possible. Leaves ctx.filter as it found it.
 */
export function drawFiltered(ctx: C2D, src: CanvasImageSource, filter: string | undefined, dx: number, dy: number, dw: number, dh: number): void {
  const f = (filter || '').trim();
  if (!f || f === 'none' || !still(src)) {
    if (f && f !== 'none') { const prev = (ctx as { filter: string }).filter; (ctx as { filter: string }).filter = f; ctx.drawImage(src, dx, dy, dw, dh); (ctx as { filter: string }).filter = prev; }
    else ctx.drawImage(src, dx, dy, dw, dh);
    return;
  }
  const s = src as object;
  let key: string, w: number, h: number;
  if (POINTWISE.test(f)) {
    [w, h] = sizeOf(src);
    key = f;
  } else {
    // blur (or a mix): cache at the size the picture covers on the frame
    const m = ctx.getTransform();
    if (Math.abs(m.b) > 1e-6 || Math.abs(m.c) > 1e-6) return direct(ctx, src, f, dx, dy, dw, dh);
    w = Math.round(dw * Math.abs(m.a)); h = Math.round(dh * Math.abs(m.d));
    key = `${f}@${w}x${h}`;
  }
  let c = cache.get(s)?.get(key) || null;
  if (!c) {
    if (key.includes('@') && lastAsk.get(s) !== key) { lastAsk.set(s, key); return direct(ctx, src, f, dx, dy, dw, dh); }
    c = filteredCopy(src, f, w, h);
    if (!c) return direct(ctx, src, f, dx, dy, dw, dh);
    put(s, key, c);
  }
  ctx.drawImage(c as CanvasImageSource, dx, dy, dw, dh);
}

function direct(ctx: C2D, src: CanvasImageSource, f: string, dx: number, dy: number, dw: number, dh: number) {
  const prev = (ctx as { filter: string }).filter;
  (ctx as { filter: string }).filter = f;
  ctx.drawImage(src, dx, dy, dw, dh);
  (ctx as { filter: string }).filter = prev;
}
