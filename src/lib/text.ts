// Small, dependency-free text helpers shared by captions, auto visuals,
// keyword punch-ins and SFX. Pure functions — no timing logic lives here.

const STOP = new Set(`a an the and or but if then than so of to in on at by for with from into onto over under about after before
during between through without within is are was were be been being am do does did done have has had having i me my mine we us our
ours you your yours he him his she her hers it its they them their theirs this that these those there here what which who whom whose
when where why how all any both each few more most other some such no nor not only own same too very can will just should would could
may might must shall also as up down out off again further once because while until against among upon via per like just even ever
never always really quite rather much many lot lots one two three thing things way got get gets getting go goes went gone come came
said says say tell told make made let lets yeah okay ok oh well now still yet already though although however hai ke ki ka ko se mein
nahi bhi aur yeh woh tha thi the hain hay kya jo`.split(/\s+/));

const STRONG = new Set(`murder killed kill death dead died blood police crime secret mystery war battle king queen empire money million
billion dollars gold fire bomb attack army soldier prison escape truth lie danger disaster storm ancient history evidence suspect
victim detective court trial ghost dark hidden shocking discovered never found missing gun knife body crash explosion revolution
president government spy power`.split(/\s+/));

// words that are fine in speech but useless as an image search
const WEAK = new Set(`nobody somebody someone anyone everyone everybody every inside outside years year later earlier today tonight
first last next many several another thing story case people person nothing something anything everything time times`.split(/\s+/));

// nouns that make good pictures
const VISUAL = new Set(`letter house mansion room city street river ocean sea ship boat train car road bridge forest mountain desert island
castle church temple palace tower prison court police army soldier war battle map document newspaper photo camera money gold
fire storm night rain snow village town market factory machine plane aircraft station hospital school office door window
trail evidence journal diary book coin crown sword gun knife body grave cemetery ruins tomb pyramid king queen president`.split(/\s+/));

export function cleanWord(w: string): string {
  return w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
}

export function isStopWord(w: string): boolean {
  return STOP.has(cleanWord(w).toLowerCase());
}

/** Is this word worth emphasising (keyword colour, punch-in, click SFX)? */
export function isKeyword(raw: string, positionInSentence = 1): boolean {
  const w = cleanWord(raw);
  if (w.length < 3) return /^\d+$/.test(w) && w.length >= 2;
  const lower = w.toLowerCase();
  if (STOP.has(lower)) return false;
  if (/^\d{2,}$/.test(w)) return true; // years / numbers
  if (STRONG.has(lower)) return true;
  if (positionInSentence > 0 && /^\p{Lu}/u.test(w) && w.length >= 4) return true; // proper noun mid-sentence
  return w.length >= 9;
}

/** 2–4 keywords describing a piece of text (proper nouns, numbers, long/strong words first). */
export function extractKeywords(text: string, max = 3): string[] {
  const raw = text.split(/\s+/).filter(Boolean);
  const scored = new Map<string, number>();
  let pos = 0; // position inside the current sentence (capitalised first words aren't proper nouns)
  raw.forEach((tok) => {
    const w = cleanWord(tok);
    const atStart = pos === 0;
    pos = /[.!?؟۔]$/.test(tok) ? 0 : pos + 1;
    if (!w) return;
    const lower = w.toLowerCase();
    if (STOP.has(lower) || WEAK.has(lower) || w.length < 3) return;
    let s = Math.min(w.length, 10) / 10;
    if (/^\d{3,4}$/.test(w)) s += 2;
    const proper = !atStart && /^\p{Lu}/u.test(w);
    if (proper) s += 1.5;
    if (STRONG.has(lower) && !/(ed|ing)$/.test(lower)) s += 1.2;
    if (!proper && /(ed|ing|ly|ize|ise)$/.test(lower)) s -= 0.9; // verbs/adverbs make poor image searches
    if (VISUAL.has(lower)) s += 0.8;
    const key = proper ? w : lower;
    scored.set(key, (scored.get(key) || 0) + s);
  });
  const out = [...scored.entries()].filter((e) => e[1] > 0.2).sort((a, b) => b[1] - a[1]).map((e) => e[0]);
  // de-duplicate case-insensitively
  const seen = new Set<string>();
  const res: string[] = [];
  for (const w of out) {
    const k = w.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    res.push(w);
    if (res.length >= max) break;
  }
  return res;
}

const EMOJI: [RegExp, string][] = [
  [/money|dollar|cash|rich|million|billion|paid|price/i, '💰'],
  [/fire|burn|flame|hot/i, '🔥'],
  [/dead|death|died|kill|murder|skull/i, '💀'],
  [/police|cop|arrest|detective/i, '🚓'],
  [/love|heart|married|wife|husband/i, '❤️'],
  [/war|battle|army|soldier|sword/i, '⚔️'],
  [/time|clock|hour|minute|year/i, '⏰'],
  [/world|earth|country|global/i, '🌍'],
  [/king|queen|crown|royal|empire/i, '👑'],
  [/secret|hidden|mystery|quiet/i, '🤫'],
  [/shock|surprise|unbelievable|insane/i, '😱'],
  [/idea|think|smart|genius/i, '💡'],
  [/phone|call/i, '📞'],
  [/car|drive|crash/i, '🚗'],
  [/ship|sea|ocean|boat/i, '🌊'],
  [/plane|flight|sky/i, '✈️'],
  [/book|story|history|ancient/i, '📜'],
  [/win|won|victory|success/i, '🏆'],
  [/danger|warning|risk/i, '⚠️'],
  [/ghost|haunted|spirit/i, '👻'],
];

export function emojiFor(word: string): string | null {
  const w = cleanWord(word);
  if (w.length < 3) return null;
  for (const [re, e] of EMOJI) if (re.test(w)) return e;
  return null;
}

export function hasRtl(text: string): boolean {
  return /[֐-ࣿ]/.test(text);
}

/** Small deterministic PRNG (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
