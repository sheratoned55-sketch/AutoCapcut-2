// RGBA → YUV 4:2:0 (I420), BT.709 limited range — the standard for HD video.
// Runs in the render workers so the FFmpeg encoder gets ready-to-encode
// frames (3 MB instead of 8 MB per 1080p frame).

// Fixed-point (×65536) BT.709 limited-range coefficients.
const YR = 11966, YG = 40254, YB = 4064;     // 0.18259 0.61423 0.06201
const UR = -6596, UG = -22189, UB = 28785;   // -0.10064 -0.33857 0.43922
const VR = 28785, VG = -26145, VB = -2639;   // 0.43922 -0.39895 -0.04027

/** Size of one I420 frame in bytes. */
export const i420Size = (W: number, H: number) => W * H + 2 * ((W >> 1) * (H >> 1));

/** Convert an RGBA buffer (W×H, W and H even) to a new I420 buffer. */
export function rgbaToI420(rgba: Uint8ClampedArray | Uint8Array, W: number, H: number): Uint8Array {
  const out = new Uint8Array(i420Size(W, H));
  const cw = W >> 1, ch = H >> 1;
  const uOff = W * H, vOff = uOff + cw * ch;
  // luma
  for (let p = 0, q = 0, n = W * H; q < n; p += 4, q++) {
    out[q] = (16 * 65536 + YR * rgba[p] + YG * rgba[p + 1] + YB * rgba[p + 2] + 32768) >> 16;
  }
  // chroma from the average of each 2×2 block
  const row = W * 4;
  for (let y = 0; y < ch; y++) {
    let p = y * 2 * row;
    let o = y * cw;
    for (let x = 0; x < cw; x++, p += 8, o++) {
      const r = (rgba[p] + rgba[p + 4] + rgba[p + row] + rgba[p + row + 4]) >> 2;
      const g = (rgba[p + 1] + rgba[p + 5] + rgba[p + row + 1] + rgba[p + row + 5]) >> 2;
      const b = (rgba[p + 2] + rgba[p + 6] + rgba[p + row + 2] + rgba[p + row + 6]) >> 2;
      out[uOff + o] = (128 * 65536 + UR * r + UG * g + UB * b + 32768) >> 16;
      out[vOff + o] = (128 * 65536 + VR * r + VG * g + VB * b + 32768) >> 16;
    }
  }
  return out;
}
