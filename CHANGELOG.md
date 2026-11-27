# Changelog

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
