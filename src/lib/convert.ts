// Import any image / video format. Formats the app can't decode directly are
// converted ONCE on import (HEIC photos in-app; everything else with the
// bundled ffmpeg in the desktop app) and cached, so preview/export just work.

const NEEDS_CONVERT_IMAGE = /\.(heic|heif|tif|tiff|tga|psd|ico|jp2|j2k|jxl|dds|exr|hdr|pcx|ppm|pgm|pbm|sgi|xbm|xwd|cr2|nef|arw|dng|raw)$/i;
const NEEDS_CONVERT_VIDEO = /\.(avi|wmv|flv|3gp|3g2|mts|m2ts|ts|mpg|mpeg|mpe|vob|ogv|mxf|asf|rm|rmvb|divx|f4v|dv|mod|tod)$/i;

export function isConvertibleImage(name: string): boolean { return NEEDS_CONVERT_IMAGE.test(name); }
export function isConvertibleVideo(name: string): boolean { return NEEDS_CONVERT_VIDEO.test(name); }

function bridge(): any {
  const b = (globalThis as any).autocapcut;
  return b && typeof b.convertMedia === 'function' ? b : null;
}

let ffmpegOk: boolean | null = null;
export async function converterAvailable(): Promise<boolean> {
  if (ffmpegOk !== null) return ffmpegOk;
  try { ffmpegOk = !!(await bridge()?.convertAvailable?.()); } catch { ffmpegOk = false; }
  return ffmpegOk;
}

const swapExt = (name: string, ext: string) => name.replace(/\.[^.]+$/, '') + ext;

/** Convert to a browser-friendly file (JPG for images, MP4/H.264 for video). Throws if it can't. */
export async function convertMedia(file: File, kind: 'image' | 'video'): Promise<File> {
  if (kind === 'image' && /\.(heic|heif)$/i.test(file.name)) {
    try {
      const heic2any = (await import('heic2any')).default as any;
      const out = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.9 });
      const blob: Blob = Array.isArray(out) ? out[0] : out;
      return new File([blob], swapExt(file.name, '.jpg'), { type: 'image/jpeg' });
    } catch { /* fall through to ffmpeg */ }
  }
  const b = bridge();
  if (!b || !(await converterAvailable())) throw new Error('This format needs the desktop app’s converter');
  const res = await b.convertMedia(file.name, await file.arrayBuffer(), kind);
  if (!res?.ok) throw new Error(res?.error || 'conversion failed');
  return new File([res.data], swapExt(file.name, kind === 'video' ? '.mp4' : '.jpg'), { type: res.type });
}

/** Can this browser actually decode the video (codec, not just the container)? */
export function probeVideo(file: Blob): Promise<{ playable: boolean; duration: number }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.preload = 'metadata'; v.muted = true;
    let done = false;
    const finish = (playable: boolean) => {
      if (done) return; done = true;
      const d = isFinite(v.duration) ? v.duration : 0;
      URL.revokeObjectURL(url); v.removeAttribute('src'); v.load();
      resolve({ playable, duration: d });
    };
    v.onloadeddata = () => finish(v.videoWidth > 0);
    v.onloadedmetadata = () => { if (v.videoWidth === 0) setTimeout(() => finish(v.videoWidth > 0), 800); };
    v.onerror = () => finish(false);
    setTimeout(() => finish(v.videoWidth > 0), 6000);
    v.src = url;
  });
}

/** Can the browser decode this image? */
export async function probeImage(file: Blob): Promise<boolean> {
  try { const b = await createImageBitmap(file); b.close(); return true; } catch { return false; }
}

/** File-picker filter: every image/video the app can import (directly or by converting). */
export const ACCEPT_MEDIA = 'image/*,video/*,.heic,.heif,.jfif,.avif,.tif,.tiff,.tga,.psd,.jp2,.jxl,.dng,.cr2,.nef,.arw,.mkv,.avi,.wmv,.flv,.3gp,.mts,.m2ts,.ts,.mpg,.mpeg,.vob,.ogv,.mxf,.asf,.f4v,.mov,.m4v,.webm,.mp4';
