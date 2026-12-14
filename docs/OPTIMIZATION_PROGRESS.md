# Export performance work — progress file

Resumable notes for the export-speed work (v3.1.0). Everything under
"Measured" was run and timed; anything else is marked as an estimate or as
untested.

## Test machine (sandbox) and its limits

- 4 vCPU Intel Xeon 2.1 GHz, no graphics card: Chromium/Electron use
  SwiftShader (software GL), so the **graphics-chip export path and the
  Quick Sync / NVENC / AMF encoders cannot be measured here.** Every number
  below is from the CPU path (CPU render workers + x264).
- The user's laptop (i7-8565U, Intel UHD 620) normally takes the graphics-chip
  path with Quick Sync. Template fixes below help both paths; their effect on
  that laptop is not measured.

## Benchmark project

`scratchpad/elx5.cjs` drives the real desktop app (Electron) end to end:
builds a 60-clip × 2 s project (120 s, 1080p, 30 fps = 3600 frames), applies
the "Wildlife Explorer" style (templates, captions, grade, film effects, SFX),
clicks Export and samples CPU/RSS. Output is checked with ffprobe (frame
count, duration, audio stream).

## Measured results (same project, same machine)

| Build | Wall time | Speed | Peak RSS | Frames in file |
|---|---|---|---|---|
| v2.8.1 | 220.1 s | 17 frames/s | 2632 MB | 3600 / 3600 |
| v3.0.0 (CPU fallback) | 231.6 s | 16 frames/s | 2363 MB | 3600 / 3600 |
| + fast readback + fused YUV | 189.1 s | 19 frames/s | 2377 MB | 3600 / 3600 |
| + template fixes | 162.4 s | 23 frames/s | 2358 MB | 3600 / 3600 |
| **v3.1.0 Balanced** (default) | **156.3 s** | 24 frames/s | 2322 MB | 3600 / 3600 |
| **v3.1.0 Fast** | **132.4 s** | 28 frames/s | 2222 MB | 3600 / 3600 |
| v3.1.0 Max quality | 181.7 s | 20 frames/s | 2378 MB | 3600 / 3600 |

v3.1.0 vs v2.8.1 on this project: Balanced **29 % less time**
(220.1 → 156.3 s), Fast **40 % less time** (220.1 → 132.4 s).
Run-to-run noise on this machine is about ±5 % (same build, 30-clip
project: 64.7 – 73.5 s).

Picture check of the finished files (ffmpeg psnr over all 3600 frames):
v3.1.0 Balanced vs the same pipeline before this round's template fixes:
average 47.2 dB, lowest frame 41.8 dB — the fixes do not change the picture.
Against the v2.8.1 file: average 44.5 dB, but 183 frames between 33.8 and
38 dB, all inside Explorer photo templates (ex-photo-card, ex-strip-reveal,
ex-compare, ex-triple-split). That difference already existed before this
round: since v2.9 the CPU path bakes the grade's colour layers into each
picture, so photos shown inside templates now carry the grade too.

Per-template drawing cost, 1080p software canvas, mean over the template's
duration (`scratchpad/tplb`):

| Template | Before | After |
|---|---|---|
| pk6-quote (Prestige pack) | 272.9 ms (worst 1712) | 10–15 ms |
| pk6-outro / intro / date / statement / chapter / label / stat | 68–223 ms | 7–16 ms |
| ex-photo-card | 94.4 ms | 44–53 ms |
| all 277 templates, mean | 9.1 ms | 5.2 ms |
| "Focus pull" template animation (5 templates) | 19.7 ms | 15.3 ms |
| pk11 graphics on the felt desk (texture cached) | 8.0–10.6 ms | 4.4–4.9 ms |
| hd-clipping (felt desk) | 23.4 ms | 15.7 ms |

In the 30-clip export the Prestige quote alone had taken 43.7 s of 130 s of
drawing (34 %).

## Root causes found

1. **Blur entrance of the Prestige pack** set a CSS blur filter on the frame
   for every word: the canvas blurred a full-frame layer per word, up to 1.7 s
   per frame in software. Now the line is drawn into a scratch canvas just big
   enough for it, blurred there, and placed on the frame.
2. **Filtered photos in templates** (sepia/grey photo cards, blurred
   backdrops) re-ran the filter over the whole picture every frame. Now the
   filtered picture is made once and reused (`src/lib/filtercache.ts`).
3. **"Focus pull" template animation** blurred a full-frame layer; now blurred
   at half size (blur ≥ 2 px hides the step).
4. **Frame readback** used `getImageData` (≈7 ms, un-premultiply) and a
   per-byte YUV converter (≈20 ms). Now `VideoFrame.copyTo` (≈1 ms) and a fused
   32-bit 2×2 converter (≈12 ms), bit-identical output.
5. Encoder: x264 `superfast` costs ≈50 ms CPU per 1080p frame on this machine
   — about a third of all CPU time of a CPU-path export.

## Quality verification

- New template drawing vs old, full 1080p frames at 5 times per template:
  PSNR 50.7 – ∞ dB, SSIM ≥ 0.997 for all changed templates (ffmpeg psnr/ssim).
- YUV conversion: max difference 0 vs the reference converter at 1920×1080,
  1080×1920, 3840×2160, 1280×720.
- Every export: frame count = expected, duration exact, AAC audio present.

## Export modes (x264, measured on 300 real 1080p frames)

| Mode | x264 settings | Encoder CPU | PSNR | SSIM |
|---|---|---|---|---|
| Fast | ultrafast, CRF 20 | 5.3 s | 46.97 dB | 0.9844 |
| Balanced (default, unchanged) | superfast, CRF 20 | 14.5 s | 47.68 dB | 0.9883 |
| Max quality | veryfast, CRF 18, 1.4× bitrate cap | 27.1 s | 49.05 dB | 0.9913 |

Hardware encoders get the matching presets (QSV veryfast/medium/slow, NVENC
p2/p4/p6, AMF speed/balanced/quality, VideoToolbox realtime on Fast) — not
measurable here. Resolution, frame rate and frame count are identical in all
modes.

## Tried and dropped (measured, no gain)

- Cached sprite for big soft card shadows (photo-stack, desk polaroids):
  photo-stack 72.6 → 64.7 ms but hd-desk-photo 34.1 → 36.4 ms. Not worth
  the extra code; reverted. The cost there is drawing the rotated photo
  itself.
- Localising main-thread pictures inside each worker (copy into the worker's
  own bitmap): 97.7 → 109.7 s on the 30-clip export. Reverted.

## Other changes in this round

- Audio: the final mix had a hard clip at ±1; now a peak limiter (ceiling
  0.98, 60 ms release). Below the ceiling the output is bit-identical
  (unit test `scratchpad/limtest.ts`).
- Loudness normalisation (opt-in): ITU-R BS.1770-4 meter (K-weighting in
  the libebur128 form, gating −70 LUFS / −10 LU). Verified: 0 dBFS 997 Hz
  sine on one channel = −3.01 LUFS (spec value), −20 dBFS stereo = −20.00;
  a −20 LUFS voice comes out at −14.00 LUFS (`scratchpad/lufstest.ts`).
  Measuring costs ≈ 0.5 s per minute of stereo audio, once per export.
- Editing intensity (Minimal / Professional / Dynamic / High Retention /
  Cinematic). Professional = the style exactly as designed (unit test
  `scratchpad/inttest.ts`).
- macOS: `h264_videotoolbox` added to the encoder list (untested — no Mac).
- Diagnostics: `globalThis.__acProfileFlush = true` before export makes the
  workers time each frame's real drawing (per-frame list in `__acSlow`).

- Worker chunk size 8 / 16 / 24 frames: 70.4 / 70.5 / 66.3 s average of two
  30-clip runs — inside the noise, kept at 8 (less memory).

## Still open / next steps

- The first frame of each worker chunk draws in ≈72 ms vs ≈33 ms for the
  rest (measured by chunk position); bigger chunks did not help measurably.
  Cause not found.
- Big soft shadows on photo cards (photo-stack, desk collage: 40–70 ms).
- Template-look colour filters (Noir / Old paper / Neon) add ≈25 ms per
  template frame.
- Graphics-chip path, Quick Sync / NVENC / AMF speed: must be measured on a
  real PC.
