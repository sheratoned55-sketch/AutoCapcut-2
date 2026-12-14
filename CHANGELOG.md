# Changelog

## 3.1.0

**Faster export — the slow parts found by measuring every frame**
- Each frame's drawing is now timed in the export workers, so slow parts show up by name. The biggest one: the **Prestige pack** (Documentary pack 6) blurred the whole frame once for every word of its "pull into focus" text — up to 1.7 s per frame. Each line is now blurred in a small canvas of its own: **272.9 → ≈12 ms per frame**, same look (PSNR ≥ 53 dB vs before).
- Photo templates with a sepia / black-and-white / blurred photo (photo cards, polaroids, desk photos, the blurred backdrop of the Photo Card) filter the picture once instead of on every frame: ex-photo-card 94 → ≈50 ms.
- The "Focus pull" template animation blurs at half size (blur hides the step): 19.7 → 15.3 ms on average.
- The felt desk texture (History Desk / pack 11) is painted once: pk11 graphics 10.6 → 4.9 ms.
- Frames are read back from the drawing canvas ≈7× faster and converted to video format (YUV) ≈1.7× faster, with bit-identical output.
- Average drawing cost over all 277 templates: 9.1 → 5.2 ms per 1080p frame.
- Measured on the same 120 s / 3600-frame 1080p project on a 4-core test machine without a graphics card: **220.1 s (v2.8.1) → 156.3 s** (Balanced, −29 %) and **132.4 s** (Fast, −40 %), every frame in the file. Details: `docs/OPTIMIZATION_PROGRESS.md`.

**Export modes**
- Export tab → **Export mode**: **Fast** (quickest encoder settings), **Balanced** (default, unchanged), **Max quality** (slower encoder settings, CRF 18 and up to 1.4× the bitrate). Same resolution, frame rate and every frame in all three. Measured with x264: Fast uses 2.7× less encoder CPU (−0.7 dB PSNR at the same bitrate), Max quality +1.4 dB PSNR for 1.8× the encoder CPU.
- Quick Sync / NVENC / AMF get the matching presets. On a Mac, Apple VideoToolbox is tried as the hardware encoder.

**Editing intensity**
- Auto motion → **Editing intensity**: Minimal, Professional (the style exactly as designed — default), Dynamic, High Retention, Cinematic. Changes camera-move strength, shot rhythm, punch-ins on key words and transition length; never image timing or content.

**Sound**
- The final mix no longer hard-clips when voice, music and sounds add up above full scale: a smooth peak limiter turns just those moments down. Below full scale the sound is bit-identical.
- Voiceover → **Loudness normalize (−14 LUFS)** (off by default): one fixed volume change for the whole mix so the voice measures −14 LUFS (ITU-R BS.1770), YouTube's playback level.

## 3.0.0

**New export engine — simple, one pass, on the graphics chip**
- The export engine is rebuilt to work like the preview: the graphics chip (Intel UHD / Iris, AMD, NVIDIA) draws every frame in one place — no render workers, no start-up test, no extra steps. It also converts each frame to video format (YUV) itself. While it draws the next frame, the previous one is already being handed to FFmpeg, so neither the CPU nor the graphics chip waits.
- FFmpeg encodes with Intel Quick Sync / NVENC / AMF when the PC has one, else x264, which now has the CPU almost to itself because drawing no longer uses it.
- Only on a PC without a usable graphics chip (e.g. a blocked driver) are frames drawn by the CPU cores, automatically.
- The progress bar shows the real speed ("speed 35 frames/s (video 30 fps)"). The video always has the frame rate you chose, with every frame.
- Verified in the desktop app: 1200 / 1200 frames in the right order, audio intact, identical picture to the previous engine (PSNR 41.8 dB; every frame ≥ 36.8 dB).

**Watch in Full HD / full screen**
- Program Monitor → **HD**: the preview is drawn at 1920×1080 instead of 960×540, with pictures loaded sharp at that size.
- **Full screen** (button or double-click the picture) always plays in Full HD — good for watching and for screen recording. Esc leaves full screen.

## 2.9.0

**Export fixed for laptops: drawing moves to the graphics chip**
- On thin laptops (e.g. Intel i7-8565U, 15 W, Intel UHD 620) exports had become very slow (≈ 5 frames/s, 3 h+ for a 30-minute video). The cause: since 2.5.2 every frame was drawn on the CPU — the grade's colour layers, film effects, vignette, grain and text shadows on every pixel in every worker — while the Intel graphics chip sat idle.
- Frames are now drawn by the **graphics chip** (Intel / AMD / NVIDIA), and the conversion to video format (YUV) happens there too with a small WebGL program. Only 3 MB per 1080p frame go to FFmpeg, and no per-pixel work is left on the CPU.
- **Self-tuning:** at the start of a long export the app draws a few real frames of your project on the graphics chip and on the CPU, times both, and uses the faster one on that computer. The choice is remembered for the session. Machines without a usable graphics chip use the CPU automatically.
- CPU drawing is cheaper too: the grade's colour layers are baked into each picture once instead of being painted over every frame, and fewer drawing workers run when x264 needs the CPU to encode.
- Progress text is clear: "speed 28 frames/s (video 30 fps)". The speed is how fast frames are made; the video itself always has the frame rate you chose, with every frame.
- Export tab → Last export shows which engine drew the frames (graphics chip / CPU), why (the test result), and the encoder (Quick Sync / NVENC / AMF / x264).
- Verified: the GPU conversion matches the CPU conversion within 1 step per pixel. Full exports on both paths have every frame and audio, and look the same (PSNR 41.8 dB).

## 2.8.1

**Packs sound and cut like themselves**
- Every Documentary pack has its own sound design for its graphics, made in the app:
  - Explorer: cinematic hit + sub drop on the intro, a slam on statements.
  - Case Files and History Desk: typing and typewriter keys, a thud when the stamp lands, a marker scribble for the red circles.
  - Archive Film: the projector.
  - Dark Mystery: radio static and glitches.
  - Future HUD: blips and data beeps.
  - Expedition: a clock tick while the number rolls.
  - Newsroom: swipes.
  - Nature Calm: soft whooshes and a chime.
  - The 21 new graphics have their own sounds too: paper slides for desk photos, marker for red circles, heartbeat, radar blips, drum hits on the triple split…
- Every pack has its own chapter transition instead of always a dip to black: film burn (Case Files, Archive), light leak (Nature Calm, History Desk), RGB-split glitch (Dark Mystery), zoom-through (Future HUD), wipe (Newsroom), flash cut (Chalkboard).
- Style tab: hovering a Documentary pack plays its own intro title and big number, so you can see each pack's animation before applying it.

## 2.8.0

**Documentary 1 – 11: complete documentary packs, each with its own animation**
Built from frame-by-frame analyses of nine reference documentaries (big wildlife / expedition channels and a history video essay). Style tab → *Documentary Packs*; each pack also comes in **Fast Hook** and **Long-form** (30 min – 2 h) cuts — 33 styles.
- Every pack has its own 8 graphics — Intro Title, Chapter Card, Name / Place, Big Number, Statement, Date, Quote, Outro + comment card — and its **own way of moving**:
  1. **Explorer** — heavy white caps, one orange word, titles snap in (95 → 100 %) on black.
  2. **Expedition** — navy panels, bracket corners, words rise one by one, numbers roll like an odometer.
  3. **Chalkboard Science** — charcoal board, lines rise out of a mask, hand-drawn underlines.
  4. **Case Files** — typewriter text with a cursor, red CONFIDENTIAL stamp.
  5. **Archive Film** — sepia serif that burns in with a soft film glow, double rules.
  6. **Prestige Streaming** — wide-spaced Didot that pulls into focus, red underline.
  7. **Newsroom** — a colour block wipes across and leaves the text behind.
  8. **Nature Calm** — thin type appearing letter by letter, slow dissolves.
  9. **Dark Mystery** — RGB-split glitch entrances, red boxes.
  10. **Future HUD** — a cyan scan line reveals the text, grid, REC corner marks.
  11. **History Desk** — photos and clippings on a dark felt desk, typewriter captions, red editor's marker circles and underlines.
- Packs place their graphics on the script automatically: a hook title from the first sentence (name in the accent colour), chapters by length (about one per 2 minutes), numbers / dates / places / people / quotes / key statements where they are said, and the outro reserved at the end. Each pack sets its own grade, captions, camera moves, pacing, shot rhythm and sound flavour.
- **21 new standalone graphics** (277 templates in total):
  - Explorer group: Strip Reveal, Triple Split, Hand-drawn Circle, Selection Box, Floating Photo Card, Rounded Compare, Dimension Line, Elevation Profile, Altitude Ladder, Globe Hotspot, Era Counter, Progress Card.
  - History Desk group: Photo on the Desk, Desk Collage + Note, Newspaper Clipping (red marker box + stamp), Old Map Route, Red Marker Circle, Typed Caption Box, Glitch Turn Statement, Self-ticking Checklist, Sticky Note.
- New look **History Desk** (cold slate grade, heavy grain, dust, vignette) and caption style **Keyword Callouts · red**.
- Fixes:
  - "1500 kilometres" is no longer mistaken for a year.
  - SRT export always contains the full subtitles, also when the screen shows keyword callouts.

## 2.7.0

**Explorer Documentary — the editing style of today's big YouTube documentary channels**
Measured on four reference videos (17–34 min, 0.2–4.5 M views): a hard cut ~95% of the time, a new shot every 2.5–3 s (faster in the first 30 s), slow push-ins and pans, white heavy capitals with one orange key word instead of running subtitles, target rings / radar pulses / loupes / danger meters, teal-amber grade with deep blacks, vignette and light grain, and a whoosh only when text appears. All of that is now in the app:
- **40 new styles** (Style tab → *Explorer Documentary*): Wildlife Explorer, Deep Jungle Expedition, Prehistoric Beasts, Extreme Places, Apex Predators, Ocean Depths, Polar & Desert Survival, Evolution Explained, Insects & Tiny Monsters, Caves & Underground — each in 4 cuts: **Explorer** (~3 s shots), **Fast Hook** (~2.2 s, punch-ins), **Long-form** (~4 s, for 30 min – 2 h videos) and **Shorts** (~1.8 s). 385 styles in total.
- **Shot rhythm** (Animation → Auto motion): a long image is shown as several shots — a hard cut to a new framing (wide → close on another part of the picture) with its own camera move — like an editor re-framing a photo. Image timing never changes; framing never shows an edge.
- **YouTube documentary pacing** (When transitions happen → *hard cuts*): straight cuts on the narration, a dip to black only at a chapter or a very long pause, an occasional short dissolve.
- **Keyword callouts** (two new caption styles): only the strongest word of a sentence pops up — a number keeps its unit ("1500 KILOMETRES", "90 PERCENT"), names and strong words in orange — never closer than 2.6 s apart and never on top of a template graphic.
- **9 Explorer templates** (168 in total): Keyword Slam, Orange Stat (counts up), Target Lock, Radar Pulse, Detail Loupe (magnifies part of your picture), Danger Meter, Heartbeat Line, Blueprint Grid, Map Ping. New template look **Explorer Orange**.
- Explorer styles place graphics on the script's own important moments (numbers, places, dates, key words) automatically; pins / targets only point at real names from the script, other graphics keep clean wording.
- New colour look **Explorer Documentary** (teal shadows, amber highlights, crushed blacks, vignette, light grain).

## 2.6.0

**New export engine (desktop app): FFmpeg, all CPU cores + the graphics chip**
- Exports in the desktop app now go through FFmpeg (bundled): frames are drawn in parallel on the CPU cores, turned into raw video and handed to FFmpeg, which encodes them with the PC's own video engine — **Intel Quick Sync** (Intel graphics, e.g. i5/i7 laptops), **NVIDIA NVENC** or **AMD AMF** — or with **x264 on all CPU cores** when there is no working graphics encoder. Each encoder is test-encoded first; if one fails during an export, the next one takes over automatically.
- FFmpeg writes every frame it is given at a constant frame rate — no dropped frames, no 12 fps files.
- Uses the whole PC: up to 6 drawing cores (was 4) plus the encoder on its own threads. Measured on a 4-core cloud PC **without** a graphics chip: a 30-minute 1080p30 documentary edit renders at a steady 29 frames/s ≈ 31 minutes (real time); 40 s takes 36 s. With Quick Sync / NVENC the encoder no longer competes with drawing, so it is faster still.
- Smaller files at the same quality (x264 CRF 20 with a bitrate cap; ≈ 12 Mbps for 1080p), AAC 192k audio, web-optimised (fast start). No tool names inside the file.
- Photos are now always prepared on the CPU, avoiding a slow per-frame copy back from the graphics chip on Windows.
- The progress window updates without re-drawing the whole editor (less work on the main thread); it shows frames, speed, encoder and time left (hours for long videos).
- The browser version keeps the previous engine (WebCodecs); the desktop app falls back to it automatically if FFmpeg cannot run.

## 2.5.2

**Smooth exports — every frame, steady frame rate**
- Some graphics-chip encoders (e.g. Intel Quick Sync through Windows Media Foundation) silently drop frames on detailed scenes (film grain, busy photos), so exports played at ~12 fps and looked laggy. The encoder now runs in variable-bitrate mode, must return 60 of 60 frames in a start test, and is watched during the export (frames in vs frames out). If it drops frames, the export restarts automatically with the software encoder and Auto remembers that for next time.
- Export tab → **Encoder**: Auto (fastest that keeps every frame) / Graphics chip / Software, plus "Try hardware again". Verified: exported files have exactly duration × fps frames and no timing gaps.

**Faster on Windows**
- Render workers draw on the CPU (no slow per-frame copy back from the graphics chip); each worker uses its own core.
- Each photo is decoded, resized and colour-graded once on the main thread and shared with all workers (was: every worker decoded every photo again).
- Projects with video clips are multi-core too: only frames that show a video are drawn on the main thread.
- For longer exports the hardware and software encoders are timed on test frames and the faster one (that keeps every frame) is used.
- Measured: 40 s of 1080p30 documentary edit — 124 s (2.5.0) → 31 s (2.5.1) → 22 s (2.5.2) on a 4-core PC without a graphics card; a 37 s project with a video clip 15.7 s → 10.8 s.
- Export tab shows the last export's speed, cores, encoder and frames written.

**Documentary rhythm instead of repetition**
- New **documentary pacing** (Animation → Auto motion → When transitions happen): straight cuts within a sentence, a dissolve where the narrator pauses (sometimes the style's film burn / light leak), a dip to black at a chapter or a long pause. Used automatically by styles with calm transitions; "On every image change" remains for Shorts / energetic styles.
- Camera moves are mixed without a fixed cycle: no move repeats within three images, tall pictures prefer tilts, wide ones pans, and each image moves at its own slightly different strength.

## 2.5.1

**Export about 4× faster, same high quality**
- Measured: 40 s of 1080p30 documentary edit (20 photos, True Crime style, captions, templates, sounds) went from 124 s to 31 s on a 4-core PC without a graphics card.
- Frames are drawn on several CPU cores at once (render workers running the same compositor as the preview) and handed to the encoder in order. Projects with video clips use one core, with all the other speed-ups.
- Each photo is decoded once, resampled once with the best filter and gets its colour grade built in — the per-frame colour filter (half of every frame's cost) is gone, and the picture is identical.
- Only the photos around the current frame are kept in memory (a moving window with read-ahead) instead of every photo at once — long videos with hundreds of photos no longer need gigabytes of RAM.
- The graphics chip's H.264 encoder (Intel Quick Sync, AMD, NVIDIA) is used when available; a 3-frame test encode proves it works first, otherwise the software encoder is used.
- Film grain and vignette are 2–3× cheaper per frame (also in the preview); grain stays crisp.
- Fewer frames wait in memory between drawing and encoding.
- Progress shows frames per second and time left; the log reports the export speed and which encoder was used.

## 2.5.0

**Styles**
- 105 new documentary styles (345 total): Cold War Files, Royal History, Disasters & Survival, Ocean & Shipwrecks, Archaeology & Lost Cities, Conspiracies & Cover-ups, Heists & Scams, Aviation Mysteries, Medical Stories, Rise & Fall of Empires, Courtroom & Trials, Investigative Report, Climate & Planet, Engineering Marvels, Urban Legends — each in 7 cuts: Classic, Cinematic, Minimal, Noir, Archive Film, Investigative, Shorts.
- Every style (all 345) now has **10 camera moves** that change image by image (never the same move twice in a row) and its own template look + animation. Animation → Auto motion shows the 10 moves: remove, add, reorder, or go back to the style's moves.
- **My styles** (Style tab): save your whole setup — camera moves, template look, captions, colour, sounds — and apply it to any project.
- The Velocity cut no longer uses spin transitions.

**Templates**
- 24 **Documentary Pro** templates (159 total), restrained broadcast-style graphics: Date Slate, Location Line, Name Super, Big Stat, Quote, Question, Key Word, Chapter Card, Archive Stamp, Source Credit, Redacted File, Timeline Bar, Map Route, Evidence Tag, Then & Now, Highlighted Line, Cinematic Title, Time Stamp Clock, In Memory, Compare Numbers, Witness Statement, News Chyron, Photo Credit, End Credits.
- **16 looks** (colours + fonts + colour treatment) and **16 animations** (in & out) for every template. Set them once for all templates (Template tab) or per template; video styles set their own unless you picked one.
- **Auto-detect important moments**: finds dates, money, numbers & stats, places, people, quotes, questions, key words and chapter turns in the script/transcript, times them to the spoken word, and suggests the matching template. Choose kinds and density (light / normal / rich), tick which to add, remove them all in one click.
- **My templates**: tick templates on the timeline → Combine → saved for every project; add with one click, edit name / layers / offsets / look / animation, delete.
- Template gallery pages 24 at a time (faster to open).

**Select, delete, replace**
- Timeline: click to select, Ctrl/Shift+click for several — templates, automatic sounds, sounds you added, caption lines, music, images — then Delete (or the Delete button). Esc clears. Overlapping templates are stacked in lanes so each can be clicked.
- Delete an image or video and choose what goes in its place: a new matching free image, a new matching free video (Pexels / Pixabay with your keys, Wikimedia Commons without), your own files (in order), or nothing (previous image extends). Media bin: **New video** button. Segment timing never changes.
- Template tab: tick boxes on the timeline list — All / From style / Detected / None — delete or combine the ticked ones.

**Speed & quality**
- Export pre-scales every image to what the frame needs with high-quality resampling: much less memory for big photos, faster frames, no shimmer on camera moves.
- 1080p export at 12 Mbps; 60 fps exports get 1.5× bitrate; encoder set to quality mode; high-quality image smoothing.
- Preview builds its render setup once per edit instead of every frame; template sources are worked out once instead of per frame; sharper preview decode.

## 2.4.1

**v1.7.3 animations, front and centre, with bulk selection**
- Animation tab now opens on **Animations (bulk)** — the 74 animations (In / Out / Combo) and transitions from v1.7.3, with live previews, favourites, speed, duration, sequences, apply to all or to selected images. Auto camera motion moved to the second tab.
- Selection tools for bulk work: **All / None / Invert**, **range** (e.g. images 5 to 20), **every Nth image**, and **Shift+click** to select everything between two images. Tiles show the image number and its segment. Works for transitions too.
- **8 Pro looks** (one click, on all or selected images): Documentary Ken Burns, True Crime Slow Push, Cinematic Glide, Story Zoom In / Out, History Archive, Calm & Dreamy, News / Explainer, Shorts Punch. Each alternates direction image by image, so no two images in a row move the same way.
- **No “AI slop” motion:** Mix (random) uses clean moves only by default and never puts the same move on two images back to back; spins, shakes, wobbles and bounces are marked **BOLD** so they are used on purpose, not everywhere.
- Animation search box. Images get bulk animations even when the edit was built by Auto Edit.
- Applying animations never changes segments, image timing or audio.

## 2.4.0

**240 video editing styles**
- 29 genres × 7 editing cuts = 203 new styles (240 total) in 18 groups: Documentary, History, True Crime, Mystery & Horror, Story, Kids, Calm & Spiritual, Education, Tech, Business, News, Lists & Facts, Travel & Lifestyle, Sports, Gaming, Social…
- Cuts follow 2026 editing trends: **Classic**, **Cinematic** (parallax, light leaks, zoom-throughs), **Shorts / Fast** (beat-pulse cuts, bold one-word captions), **Minimal**, **Retro Film** (VHS/Super 8, RGB glitch), **Dark & Moody** (noir, vertigo, black dips) and **Velocity Edit** (speed-ramp zooms, spin & flash hits).
- Each style sets camera motion, transitions, look, captions, sound flavour and story/photo templates placed on your segments. Style tab: search, group chips, “show more”.

**Photo templates — you choose the images**
- 33 new photo templates (135 templates total): polaroid trio, side by side, collage ×3 / ×4, diagonal VS, film strip, evidence board, phone / laptop / retro TV / cinema screen, magazine cover, newspaper photo page, profile circle, ID card, Wanted poster, case file folder, before/after slider, picture-in-picture, torn paper, vintage postcard, museum frame, instant photo develop, photo fan, zoom detail circle, location photo pin, photo timeline, social post, mosaic, iris reveal, three rows, scrapbook, hero photo title.
- Template tab → **Images in this template**: pick any image from your project for each slot, or upload a new picture (kept with the project). Empty slots use the image under the template and the next ones. Works in preview and export; older photo templates (split compare, before/after, triptych, polaroid…) got image slots too.

**Professional sound design**
- 28 new in-app sounds (59 total), built with studio-style filtered layers: soft/heavy whoosh, swipe, zoom whoosh, reverse cymbal, whoosh + hit, tape stop, trailer braam, sub drop, cinematic hit, metal hit, text slam, low thud, short riser, tension strings, ghost whisper, radio static, text pop, type click, UI blip, notification, chime, magic shimmer, camera flash, mouse click, film projector, water drop, paper slide.
- Auto sound design: a sound on **every image change** (not only transitions), matched sounds for all new transitions, **pops when template keywords/numbers appear**, photo-template sounds (flash, paper, notification…), caption keyword pops with density off / some / many. 6 new flavours: Cinematic, Horror, Hype, Tech, Calm, Kids. On by default for new projects.

**More animation**
- 16 new camera moves (26 total): velocity speed-ramp, beat pulse, 2.5D parallax, orbit, tilt up/down, snap zoom, diagonal drift, vertigo, elastic pop, impact shake, slow reveal, spiral, push & pull, float up, whip & settle.
- 20 new transitions (37 total) incl. shape reveals (circle, heart, diamond, clock wipe, blinds, bars, split open, wipes, diagonal) plus flash cuts, light leak, RGB split, zoom-through, spin zoom, whip right/up, shake cut, drop-in.

**Captions**
- On by default for every new project.
- When transcription was skipped or failed, captions use your script text; the Captions tab explains why and offers **Transcribe for captions** — adds word-by-word timing without changing segments, images or timing. The timeline says when there are no caption words yet.

## 2.3.2

**Transcription works again (stuck at “part 1/2, 0%”)**
- The offline engine (whisper.cpp) is built from the **exact same version that v1.7.3 used** — the last build that transcribed correctly on your PC. 2.0–2.2 used a newer upstream version tuned to the build server's CPU, and 2.3.0–2.3.1 an older release; when the engine could not run, the app quietly switched to the very slow in-browser engine, which looked stuck.
- Three engine builds are shipped and tried automatically: **Fast (AVX2)**, **Classic** (identical flags to v1.7.3) and **Compatible** (older CPUs). The one that works is remembered. Each build is test-run on the build server before packaging.
- If an engine can't run, the progress text and Logs now say **why** (e.g. CPU not supported, missing Windows file, blocked by antivirus) instead of sitting at 0%. A stuck engine is abandoned after 4 minutes, not 10.
- **Settings → Test offline engine** runs every engine build on a 2-second clip and shows which work on your PC and how fast.

## 2.3.1

**Your pictures always show up**
- The Windows “Select Folder” window only lists folders, so a folder full of pictures looks empty (“No items match your search”). That's normal — but confusing. Every media chooser (New Project, One-Click wizard) now has **Select image / video files** (shows your pictures with thumbnails), **Choose a folder**, and drag & drop, plus a note explaining the folder window.
- Right after choosing, the app shows **what it found**: how many images/videos, numbered vs not, file names and thumbnails — or a clear warning if the folder has no pictures.
- **Images without a number in the name** (e.g. “ChatGPT Image Nov 27….png”, “image (3).webp”, “alaska.png”) are no longer skipped: they fill the segments that have no numbered media, in file-name order. Numbered files still go exactly to their segment; timings are unchanged. With no script, each picture gets its own segment.
- The Media report lists “Used in name order” files, and a newly opened project no longer shows the previous project's report.

## 2.3.0

**Transcription no longer gets stuck**
- The offline speech engine was compiled for the build server's own processor, so on many laptops it crashed and the app silently fell back to the very slow in-browser engine (“part 1/2, 0%” for a long time). It is now built for every PC in two versions — fast (AVX2) and compatible (older CPUs) — with automatic fallback, a 10-minute safety timeout per chunk, and a pinned whisper.cpp release.
- Progress now updates every minute of audio; the One-Click window shows elapsed time, which engine is running and a **Skip transcription** button.
- The preview no longer redraws while idle, keeping your CPU free for transcription and export.

**Any image or video format**
- Imports TIFF, PSD, TGA, RAW, iPhone **HEIC** photos and **AVI, MKV, WMV, FLV, MTS, MPG, 3GP, VOB, iPhone HEVC .mov** videos — converted once on import to JPG / MP4 (bundled ffmpeg in the desktop app), cached, and listed in the Media report.
- **Replace / add media anywhere:** drag files onto a segment (drop = replace, Shift+drop = add), onto a timeline clip, or anywhere in the Media panel (numbered files go to their segment). New **Replace** and **Add more** buttons, per-file remove.

**102 templates** (70 new): Lower Thirds ×14, Titles ×14, Callouts ×10, Social & CTA ×10, Data & Info ×10 (bar chart, donut %, progress, stats, compare, steps, checklist, pros & cons, calendar, clock), Notes & Chats ×6 (post card, chat messages, handwritten note, sticky note, redacted doc, old letter), Location & Time ×6 — with search and group filters, editable text and matching sounds.

**30 video editing styles** (18 new): Streaming Docuseries, Video Essay, High-Energy Challenge, Lo-fi Chill, Travel Film, Corporate Promo, Cinematic Memories, Gaming Montage, Podcast Clips, Motivational, Sports Highlights, Property Tour, Product Showcase, Horror Story, Science Explained, Money & Finance, Biography, Top 5 Countdown — each places its own templates with text filled from your script, plus its own motion, transitions, captions, look and sound flavour.

## 2.2.1 — images are detected reliably

- **More file names understood:** `Scene 2.png`, `image_03.jpg`, `4 (1).jpg`, `12 - police car.jpg`, `img-4-2.jpg`, `Segment 7a.jpg` now match their segment (names that already worked are unchanged; camera names like `DSC0001234.jpg` are still ignored).
- **`.jfif`, `.avif`, `.jpe` images** are supported (Windows often saves downloaded JPGs as .jfif).
- **Subfolders** inside the chosen folder are scanned (2 levels).
- **Images and videos can be in the same folder** — a video in the images folder (or an image in the videos folder) is used.
- **Nothing is skipped silently:** the Media panel shows what was found and lists every skipped file with the reason (no number in the name, unsupported format like HEIC, number higher than your segments, or no folder access) plus **scan again**.
- **Folder access** is requested at the moment you click (Create / Auto build), so access lost after restarting the app no longer makes images disappear.
- **No script + numbered images:** Auto build now makes exactly one segment per image number (cut at sentence ends), so image 1 → segment 1, image 2 → segment 2…

## 2.2.0

**Sound effects — 31 sounds, all made in the app (no sound files)**
- New: Swoosh Up, Wind Pass, Reverse Swell, Record Scratch, Bass Drop, Orchestral Stinger, Thunder, Tension Drone, Clock Tick-Tock, Pop, Bubble Pop, Sparkle, Data Beep, Cash Register, Keyboard Typing, Page Turn, Marker Scribble — grouped as Transitions, Impacts, Tension, Text & UI, Foley.
- **Auto sound design:** a matching sound for every transition, every template animation beat (shutter clicks on photo drops, typing on documents, ding on fact boxes, cash register on money counters…), keyword pops and hard cuts — timed to the exact frame, never stacked, sitting under the voice.
- 9 sound flavours (Documentary, Storytelling, Trailer, Viral, True Crime, News, Explainer, Dreamy, Retro); each video template style switches on its own flavour. Per-template sound override (auto / none / any sound).

**Animation templates — 32 (14 new “Motion & Callouts”)**
- Subscribe Reminder, Kinetic Text, Quote Card, Countdown Number, Number Counter, Map Pin Drop, Arrow Callout, Zoom Spotlight, Split Screen ×3, Breaking News Bar, Pinned Polaroid, Typewriter Title, Glitch Title, Highlighted Quote.
- Video template styles now use them automatically (Viral: kinetic hook + subscribe; Explainer: number counter; News: breaking-news bar; True Crime: pinned polaroid + spotlight; History: map pin + quote; Storytelling: typewriter intro; Mystery: glitch intro…).

## 2.1.0

**Fixes**
- Old projects can be deleted again: the trash button no longer opens the project. New **Select → Delete** on Home removes several projects at once and frees their stored media.

**Video template styles (animation & story) — 12 packs**
- Documentary, Storytelling, Cinematic Trailer, Shorts / Viral, True Crime Investigation, News Report, Explainer, History Lesson, Mystery / Suspense, Memories Slideshow, Dreamy Story, Handheld Vlog.
- Each sets its own camera-motion engine (10 engines: documentary Ken Burns, storytelling reveal, cinematic roll, viral zoom-pop, handheld sway, slideshow pans, news slide-in, dreamy float, trailer push, explainer pop), transitions, punch-ins and captions, and places story templates on your segments (intro, chapter cards, location labels, fact boxes, timeline, newspaper, case file, outro) — all editable, never overlapping, removable in one click.

**Documentary looks — 21 one-click styles for every image and video**
- Archive (1900s Silent Film, WWII Newsreel, National Archives, Old Photo Album, Projector Room, Damaged Film), True Crime (Netflix-style, CCTV, Evidence Files, Horror, Film Noir), Cinematic (History Channel, Cinematic Epic, Nature, Dreamy AI Story), Retro (VHS 90s, Super 8, Camcorder REC, Old TV), Clean (Modern, YouTube Explainer).
- New film & camera effects with sliders: scratches, dust, projector flicker, gate weave, light leaks, burnt edges, dreamy glow, VHS tape, cinema bars, frames (film strip, polaroid, old TV, rounded) and stamps (VHS date, CCTV, camcorder REC, archive) with editable text.
- Wizard: pick a video template style + documentary look when creating.

Styles only change the look and motion — segments, timing and media are never touched (verified by tests).

## 2.0.0

A full standalone video editor — no CapCut needed. The segment, timing, audio decoding, transcription and image-matching logic is unchanged (one bug fix noted below).

**New editor**
- Pro dark editor: media bin, program monitor (safe margins, 16:9 / 9:16 / 1:1 preview, thumbnail grab), inspector tabs (Script, Template, Captions, Animation, Color, Audio, Export) and a multi-track timeline (video, templates, captions, voiceover, music, SFX) with zoom and scrubbing.
- New Home: Create from Audio (Auto), Create from My Media, Templates Gallery, My Projects, recipe chips.
- Editable project name, undo/redo (Ctrl+Z / Ctrl+Shift+Z), autosave status, English/Urdu labels.

**Auto media (audio-only projects)**
- One-Click Auto Edit wizard: drop the voiceover (optional media folder), pick a style + caption style or a recipe → Transcribing → Finding free images → Building timeline → Applying style, with cancel.
- Free stock images per segment from Pexels and Pixabay (your own free keys in Settings, stored only on this PC), Wikimedia Commons and Openverse. Each image keeps its source, author, licence and page link ("Free • Pexels" badges); Re-fetch with a custom search, replace with your own file, or clear. Segments with no result stay empty so the previous image extends over them. Polite request pacing, caching, and auto-skip when a site rate-limits. Credits file for your YouTube description.

**Templates, captions, look**
- 18 documentary templates (Title Card, Label Overlay, Split Compare, Lower-Third Quote, Historical Timeline, Newspaper Headline, Cinematic Intro, Map Journey, Document Zoom, Chapter Card, Photo Stack Reveal, Before/After Slider, Fact Box, Red Circle Highlight, Ken Burns, Reveal Card, VS Comparison Card, Outro Card) with editable text, duration, easing and speed, plus a hook builder.
- 21 caption styles built from the transcript's own word timings, custom style editor, save-as-preset, find & replace, per-line edits, SRT export.
- Auto animation: alternating Ken Burns (never the same move twice in a row), keyword punch-ins, style-based transitions (incl. new Film Burn and Zoom Cut).
- Colour grades (Teal & Orange, Vintage Film, Dark Moody, Golden Hour, B&W Archive, 1900s Sepia, Cold Archive, Faded 70s), brightness-adaptive exposure, per-clip grade, film grain, vignette. Preview and export use the same renderer.

**Audio**
- Silence remover (threshold + min gap, non-destructive, one-click Undo).
- Background music with auto-duck under the voice; 14 sound effects synthesized in the app (whoosh, impact, riser, shutter, typewriter…), auto on cuts / template reveals / keywords or placed by hand; voice clean; volume without pitch change.

**Export**
- 16:9 + 9:16 + 1:1 (and 4:3) in one job with captions/templates re-laid out per size; streams to your chosen folder; Opus fallback when AAC isn't available; recipes save the whole setup.

**Fixes**
- Timeline: when the first 2+ segments had no media, the first image was extended the wrong way (black start, video longer than the audio). Missing segments are now covered last-to-first; every other case produces the identical timeline as before.
- Audio parts added by drag-and-drop now load in folder-linked projects.
