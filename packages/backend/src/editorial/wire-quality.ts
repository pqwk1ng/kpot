// Wire quality gates (KPOT direct path): the checks a rule judgement passes before its title may
// reach the site, and the near-duplicate match that keeps one card per event on the wire.
// Everything here is a pure function over titles, so the ops scripts (wire-guard-check,
// wire-dedup-dryrun) exercise exactly what production runs.
// Precision beats recall throughout: a held item waits for a human, a wrongly merged card hides news.
import { readFileSync } from "node:fs";
import path from "node:path";
import { IDENTITY_LEXICON } from "@aihot/industry/taxonomy";
import { REPO_ROOT } from "../config.ts";
import { collapseWhitespace, decodeEntities } from "../lib/text.ts";

// ── Numeric guard ───────────────────────────────────────────────────────────────────────────
// Machine translation drops and invents numbers quietly (an Argos sample lost "초동 300만 장"
// whole). The figures fans check — sales, chart ranks, dates — are compared as a multiset of
// numeric tokens after both sides are normalised to Arabic digits: English month and number
// words, Chinese numerals and full-width digits all become digits before extraction.

const MONTHS: Record<string, number> = {
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6,
  july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
  jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};

const NUMBER_WORDS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};

const CN_DIGIT: Record<string, number> = { 零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const CN_UNIT: Record<string, number> = { 十: 10, 百: 100, 千: 1000, 万: 10000, 亿: 100000000 };
/** A lone Chinese numeral counts as a figure only next to these: a chart rank, a date, a count. */
const CN_NUMERIC_AFTER = "位冠名张人次天周集话场岁月日年弹辑";
const CN_NUMERIC_BEFORE = "第约共达超近连";

/** One maximal run of Chinese numeral characters → its value, or null when it is not a plain number. */
function chineseNumeralValue(run: string): number | null {
  let total = 0;
  let section = 0;
  let digit = -1;
  for (const ch of run) {
    if (ch in CN_DIGIT) { digit = CN_DIGIT[ch]!; continue; }
    const unit = CN_UNIT[ch];
    if (unit === undefined) return null;
    if (unit >= 10000) {
      total += (section + (digit < 0 ? 0 : digit)) * unit;
      section = 0;
    } else {
      section += (digit < 0 ? 1 : digit) * unit;
    }
    digit = -1;
  }
  return total + section + (digit < 0 ? 0 : digit);
}

/** Chinese numeral runs that read as figures become Arabic digits; idiomatic ones （一首歌） stay words. */
function convertChineseNumerals(text: string): string {
  return text.replace(/[零一二三四五六七八九两十百千万亿]+/g, (run, offset: number, whole: string) => {
    const hasUnit = [...run].some((ch) => ch in CN_UNIT);
    if (!hasUnit && run.length === 1) {
      const before = whole[offset - 1] ?? "";
      const after = whole[offset + run.length] ?? "";
      if (!CN_NUMERIC_AFTER.includes(after) && !CN_NUMERIC_BEFORE.includes(before)) return run;
    }
    const value = chineseNumeralValue(run);
    // A bare 万/亿 with no figure before it is an idiom （万众瞩目）, not a number: leave it a word.
    if (value === null || (value === 0 && !run.includes("零"))) return run;
    return String(value);
  });
}

/** Every numeric token of a title, normalised, as a sorted multiset ready to compare. */
export function numericTokens(rawTitle: string): string[] {
  let text = decodeEntities(rawTitle).replace(/[０-９]/g, (ch) => String(ch.charCodeAt(0) - 0xff10));
  text = text.replace(/(\d),(?=\d)/g, "$1"); // 1,000 → 1000, on both sides alike
  text = text.replace(/\b(\d+):00\b/g, "$1"); // 18:00 → 18 (a translation may keep only the hour)
  // Separator dates (2026.01.08, 2026-01-08, 01/08/2026) split into their parts, so a translation
  // that renders the same date with 年月日 compares equal instead of mismatching on "2026.01".
  text = text.replace(/\b(\d{4})[.\/-](\d{1,2})[.\/-](\d{1,2})\b/g, "$1 $2 $3");
  text = text.replace(/\b(\d{1,2})[.\/](\d{1,2})[.\/](\d{4})\b/g, "$3 $1 $2");
  // Myriad units are full values on every side: Korean 300만, Chinese 300万 and 三百万 are one
  // figure (3,000,000), and comparing face values would hold every sales headline ever written.
  text = text.replace(/(?<!\d)(\d{1,7}(?:\.\d+)?)\s*(?:억|亿)/g, (_, n: string) => String(Math.round(Number(n) * 100_000_000)));
  text = text.replace(/(?<!\d)(\d{1,7}(?:\.\d+)?)\s*(?:만|万)/g, (_, n: string) => String(Math.round(Number(n) * 10_000)));
  // The one English ordinal the beat always translates as a figure: a "first win" is a 一位.
  text = text.replace(/\bfirst\s+(win|place)\b/gi, " 1 $1 ");
  text = text.replace(/\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\b/gi,
    (m) => ` ${MONTHS[m.toLowerCase()]} `);
  text = text.replace(/\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\b/gi,
    (m) => ` ${NUMBER_WORDS[m.toLowerCase()]} `);
  text = convertChineseNumerals(text);
  // String(Number()) folds leading zeros (01 = 1) so a padded date and a bare one compare equal.
  return (text.match(/\d+(?:\.\d+)?/g) ?? []).map((t) => String(Number(t)))
    .sort((a, b) => Number(a) - Number(b) || a.localeCompare(b));
}

export interface NumericVerdict { mismatch: boolean; onlyOriginal: string[]; onlyTranslated: string[] }

/** The figures of the original title and of its translation must agree exactly. */
export function numericVerdict(originalTitle: string, translatedTitle: string): NumericVerdict {
  const a = numericTokens(originalTitle);
  const b = numericTokens(translatedTitle);
  const onlyOriginal = [...a];
  const onlyTranslated: string[] = [];
  for (const token of b) {
    const i = onlyOriginal.indexOf(token);
    if (i >= 0) onlyOriginal.splice(i, 1);
    else onlyTranslated.push(token);
  }
  return { mismatch: onlyOriginal.length > 0 || onlyTranslated.length > 0, onlyOriginal, onlyTranslated };
}

// ── Glossary conformance ────────────────────────────────────────────────────────────────────
// The names a title names must survive translation in their standard form (industry/glossary.json):
// a group the machine dropped or re-transliterated is a wrong headline even when the sentence reads
// fine. Detection and the standard check share one boundary rule so short Latin names (IVE) are
// neither invented out of "live" nor lost inside another word.

interface GlossaryEntry { standard: string; variants: string[] }

let glossaryEntriesCache: GlossaryEntry[] | null = null;

export function glossaryEntries(): GlossaryEntry[] {
  if (glossaryEntriesCache) return glossaryEntriesCache;
  const file = JSON.parse(readFileSync(path.join(REPO_ROOT, "industry/glossary.json"), "utf8")) as { entries: GlossaryEntry[] };
  glossaryEntriesCache = file.entries;
  return glossaryEntriesCache;
}

function mentions(text: string, name: string): boolean {
  if (/^[a-z0-9 ]+$/i.test(name) && name.replace(/ /g, "").length <= 3) {
    return new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(text);
  }
  return text.toLowerCase().includes(name.toLowerCase());
}

/** Standards named by the original title but missing from its translation. */
export function glossaryViolations(originalTitle: string, translatedTitle: string): string[] {
  const missing: string[] = [];
  for (const entry of glossaryEntries()) {
    const named = mentions(originalTitle, entry.standard) || entry.variants.some((v) => mentions(originalTitle, v));
    if (named && !mentions(translatedTitle, entry.standard)) missing.push(entry.standard);
  }
  return missing;
}

// ── Noise ───────────────────────────────────────────────────────────────────────────────────
// Pages that are not news whatever source carries them: policies, terms, site furniture. Matched
// against the original title; a hit settles the article without publishing.

const NOISE_TITLE_PATTERNS: RegExp[] = [
  /privacy policy|terms of (service|use)|cookie policy|all rights reserved/i,
  /개인정보\s?처리방침|이용약관|영상정보처리기기|이메일\s?무단\s?수집\s?거부|저작권\s?정책|사이트맵/,
  /隐私政策|用户协议|服务条款|版权声明|网站地图/,
];

const NOISE_EXACT_TITLES = new Set(["공지사항", "공지", "notices", "notice", "home", "首页", "公告"]);

export function noiseTitle(title: string): boolean {
  const clean = collapseWhitespace(title);
  if (NOISE_EXACT_TITLES.has(clean.toLowerCase())) return true;
  return NOISE_TITLE_PATTERNS.some((p) => p.test(clean));
}

/**
 * Corporate-boilerplate markers for the JYP IR board, written into the source's
 * config.ingestNoiseFilter (the collector's own admission filter) by the ops pass; kept here so the
 * dry-run script judges stored titles by the same list that production admission will use.
 */
export const JYP_IR_DROP_MARKERS: string[] = [
  "주주총회", "사업보고서", "분기보고서", "반기보고서", "감사보고서", "주요사항보고서",
  "사외이사", "배당", "유상증자", "무상증자", "전환사채", "임원변동", "주식매수선택권",
  "shareholders' meeting", "annual general meeting", "dividend", "quarterly report", "annual report",
];

// ── Near-duplicate matching ─────────────────────────────────────────────────────────────────
// One card per event on the wire: a later report merges into the earliest published one when the
// primary entity agrees, the original-language titles are near-identical and the two are close in
// time. Conflicting figures veto a merge outright — episode 3 is not episode 5, however similar
// the headlines around them read.

/** Titles compared by their letters and digits only: case, spacing and punctuation carry no news. */
export function normalizeTitle(title: string): string {
  return decodeEntities(title).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

function bigrams(text: string): Map<string, number> {
  const out = new Map<string, number>();
  for (let i = 0; i + 1 < text.length; i += 1) {
    const g = text.slice(i, i + 2);
    out.set(g, (out.get(g) ?? 0) + 1);
  }
  return out;
}

/** Dice coefficient over character bigrams of the normalised titles, in [0, 1]. */
export function titleSimilarity(a: string, b: string): number {
  const na = normalizeTitle(a);
  const nb = normalizeTitle(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const [short, long] = na.length <= nb.length ? [na, nb] : [nb, na];
  if (long.includes(short) && short.length / long.length >= 0.6) return 0.9;
  const ga = bigrams(na);
  const gb = bigrams(nb);
  let shared = 0;
  for (const [g, n] of ga) shared += Math.min(n, gb.get(g) ?? 0);
  return (2 * shared) / ((na.length - 1) + (nb.length - 1));
}

/** The entity a title is about: the lexicon match that starts earliest in the title. */
export function primaryEntity(title: string): string | null {
  let best: { id: string; at: number } | null = null;
  for (const entry of IDENTITY_LEXICON) {
    for (const pattern of entry.patterns) {
      const m = pattern.exec(title);
      if (m && (best === null || m.index < best.at)) best = { id: entry.id, at: m.index };
    }
  }
  return best?.id ?? null;
}

/** Every entity a title names. Two reports of one event name the same set; a report about a
 * different member of the same group does not — however similar the rest of the headline reads. */
export function entitiesOf(title: string): Set<string> {
  return new Set(IDENTITY_LEXICON.filter((e) => e.patterns.some((p) => p.test(title))).map((e) => e.id));
}

/** Both titles carry figures and share none: different episodes, ranks or dates — never a merge. */
export function figuresConflict(a: string, b: string): boolean {
  const ta = numericTokens(a);
  const tb = numericTokens(b);
  if (!ta.length || !tb.length) return false;
  return !ta.some((t) => tb.includes(t));
}

/** The glossary standards a title names (industry/glossary.json: groups and members alike). */
export function glossaryNamesOf(title: string): Set<string> {
  const out = new Set<string>();
  for (const entry of glossaryEntries()) {
    if (mentions(title, entry.standard) || entry.variants.some((v) => mentions(title, v))) out.add(entry.standard);
  }
  return out;
}

/**
 * A one-span swap: the titles are identical but for a single short span in the middle — a different
 * member's name （윈터 ↔ 지젤）, or a flipped word （확정 ↔ 연기）. Same-story rephrases differ all
 * over; a swap differs exactly where it matters, so it vetoes a merge however high the similarity.
 */
export function nameSwap(a: string, b: string): boolean {
  const na = normalizeTitle(a);
  const nb = normalizeTitle(b);
  if (Math.abs(na.length - nb.length) > 1 || na === nb) return false;
  let pre = 0;
  while (pre < Math.min(na.length, nb.length) && na[pre] === nb[pre]) pre += 1;
  let suf = 0;
  while (suf < Math.min(na.length, nb.length) - pre && na[na.length - 1 - suf] === nb[nb.length - 1 - suf]) suf += 1;
  const midA = na.length - pre - suf;
  const midB = nb.length - pre - suf;
  // A mid-title swap keeps a shared tail; a tail swap （확정 ↔ 연기, Korean headlines end on the
  // verb) is the same length with the difference at the end. An append is neither: lengths differ.
  return pre >= 3 && midA >= 1 && midA <= 8 && midB >= 1 && midB <= 8 && (suf >= 3 || na.length === nb.length);
}

export const DEDUP_WINDOW_MS = 48 * 3600_000;
export const DEDUP_MIN_SIMILARITY = 0.55;

export interface DedupCandidate { articleId: string; title: string; titleZh?: string | null; at: Date }
export interface DedupMatch { articleId: string; similarity: number }

/**
 * The published wire item a new report duplicates, if any. All of: the same primary entity, the
 * same full entity set (a different member's solo is a different story), within the window, no
 * conflicting figures, and titles similar enough — judged on the originals and, when both sides
 * have one, on the Chinese translations, which is what lets a Korean report and an English one
 * recognise each other at all. The best similarity wins; ties go to the earlier item.
 */
export function findDuplicate(
  self: { title: string; titleZh?: string | null; at: Date },
  candidates: DedupCandidate[],
  opts: { windowMs?: number; minSimilarity?: number } = {},
): DedupMatch | null {
  const entity = primaryEntity(self.title);
  if (!entity) return null;
  const selfEntities = entitiesOf(self.title);
  const windowMs = opts.windowMs ?? DEDUP_WINDOW_MS;
  const min = opts.minSimilarity ?? DEDUP_MIN_SIMILARITY;
  let best: (DedupMatch & { at: Date }) | null = null;
  for (const c of candidates) {
    if (Math.abs(c.at.getTime() - self.at.getTime()) > windowMs) continue;
    if (primaryEntity(c.title) !== entity) continue;
    const theirs = entitiesOf(c.title);
    if (theirs.size !== selfEntities.size || [...theirs].some((id) => !selfEntities.has(id))) continue;
    if (figuresConflict(self.title, c.title)) continue;
    // Named people must agree too, wherever the glossary knows them (에스파 윈터 is not 에스파 지젤).
    const selfNames = glossaryNamesOf(self.title);
    const theirNames = glossaryNamesOf(c.title);
    if (selfNames.size && theirNames.size
      && (theirNames.size !== selfNames.size || [...theirNames].some((n) => !selfNames.has(n)))) continue;
    if (nameSwap(self.title, c.title)) continue;
    if (self.titleZh && c.titleZh && nameSwap(self.titleZh, c.titleZh)) continue;
    let similarity = titleSimilarity(self.title, c.title);
    if (self.titleZh && c.titleZh) similarity = Math.max(similarity, titleSimilarity(self.titleZh, c.titleZh));
    if (similarity < min) continue;
    if (!best || similarity > best.similarity || (similarity === best.similarity && c.at < best.at)) {
      best = { articleId: c.articleId, similarity, at: c.at };
    }
  }
  return best ? { articleId: best.articleId, similarity: best.similarity } : null;
}

// ── Relevance gate （题材过滤， Wave 2026-11-29) ─────────────────────────────────────────────
// General-entertainment wires report everything — travel variety, actor sightings, influencer
// gossip. What reaches a K-pop wire from them must touch the music/idol world: it names a known
// entity (the identity lexicon / an entity: tag), or it carries a music-industry keyword in
// Korean, English or Chinese. Pure screen/actor/influencer items with neither are stopped.
// Official first-hand sources (agencies, Circle) and artist channels are exempt — their whole
// output is the industry's own voice. Precision beats recall, as everywhere in this file: the
// keyword list is deliberately narrow (no bare "drama", "variety", "record", "발매"), and the
// read layer mirrors this exact rule in SQL (publication/pool.ts) for the model-written line.

/** Media wires that report all of entertainment, not just music: their items pass the gate. */
export const GATED_MEDIA_SOURCES: readonly string[] = [
  "rss-tvreport", // TV Report — general entertainment desk
  "rss-yonhap", // Yonhap entertainment wire
  "rss-koreaboo", // Koreaboo — K-entertainment, carries actor/influencer news
  "rss-hellokpop", // hellokpop
  "rss-kpoppost", // KpopPost
  "rss-theseoulstory", // The Seoul Story
  "rss-soompi", // Soompi's main feed (its Music feed is music-only and stays ungated)
];

/** Music-industry keywords (KO/EN/ZH), matched case-insensitively as substrings. */
export const MUSIC_KEYWORDS: readonly string[] = [
  // Korean
  "컴백", "앨범", "싱글", "신곡", "음원", "음반", "가수", "아이돌", "데뷔", "솔로", "타이틀곡",
  "수록곡", "선공개", "뮤직비디오", "뮤직뱅크", "음악중심", "인기가요", "엠카운트다운", "쇼챔피언", "케이팝",
  "더쇼", "음방", "콘서트", "월드투어", "투어", "밴드", "팬미팅", "팬콘", "시상식", "골든디스크", "차트",
  // ("1위" is deliberately absent: in entertainment headlines it as often means a ratings #1
  // for a variety show as a music-show win — a variety ratings piece passed on it, 2026-12-03.
  // Real music-show wins carry the show's name, which is in this list.)
  "빌보드", "써클차트", "멜론", "스포티파이", "오리콘", "초동", "한터", "판매량", "밀리언", "직캠",
  "쇼케이스", "티저", "트랙리스트", "컨셉 포토", "하이라이트 메들리", "전속계약",
  // English
  "comeback", "album", "single", "idol", "singer", "debut", "solo", "title track", "music video",
  "teaser", "showcase", "world tour", "tour dates", "on tour", "concert", "fan meeting", "billboard", "chart", "melon",
  "spotify", "oricon", "hanteo", "pre-release", "ost", "golden disc",
  "k-pop", "kpop", "inkigayo", "music bank", "music core", "m countdown", "show champion",
  // Chinese
  "回归", "专辑", "单曲", "音源", "歌手", "偶像", "出道", "主打歌", "先行曲", "概念照", "打歌",
  "榜单", "演唱会", "巡演", "巡回", "乐队", "见面会", "颁奖", "销量", "初动", "新歌", "迷你专辑", "正规专辑", "数字单曲",
  "合约", "解约", "续约",
];

/**
 * Whether one keyword hits a (lower-cased) text. CJK keywords match as substrings — their
 * scripts have no word boundaries to lean on. Latin keywords must stand as words: plain
 * substring matching let "ost" pass any headline containing "Host" (two entertainment-awards
 * hosting items reached the wire on it, 2026-12-03) and would let "txt" fire inside other
 * words. The read layer mirrors this split in SQL (publication/pool.ts).
 */
export function keywordHit(keyword: string, lowerText: string): boolean {
  const w = keyword.toLowerCase();
  if (/[^\x00-\x7f]/.test(w)) return lowerText.includes(w);
  const escaped = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:[^a-z0-9]|$)`).test(lowerText);
}

/** Keywords the SQL mirror matches as substrings (anything non-ASCII); the rest go in the regex. */
export function substringKeywords(keywords: readonly string[]): string[] {
  return keywords.filter((w) => /[^\x00-\x7f]/.test(w));
}

/** A Postgres regex (for ~*) matching any of the Latin keywords as whole words, or null if none. */
export function latinKeywordRegex(keywords: readonly string[]): string | null {
  const latin = keywords.filter((w) => !/[^\x00-\x7f]/.test(w)).map((w) => w.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!latin.length) return null;
  return `(^|[^a-z0-9])(${latin.join("|")})([^a-z0-9]|$)`;
}

/** The music keywords inside a text (the same rule the SQL gate runs). */
export function musicKeywordsIn(text: string): string[] {
  const lower = text.toLowerCase();
  return MUSIC_KEYWORDS.filter((w) => keywordHit(w, lower));
}

// ── K-pop-only gate for global music media (Wave 2026-11-29) ──────────────────────────────────
// Billboard reports all of Western music: a Ye single, WWE streaming guides and Black Friday
// deals all carry music keywords, and one Ye item was even selected at 80. For a global wire,
// "music" is not evidence — only K-pop is: a known entity (lexicon/glossary, or an entity: tag),
// or an explicit K-pop/Korea context word, or a headline name from the glossary. The read layer
// mirrors this in SQL with KPOP_CONTEXT_KEYWORDS (names included, substring form).

/** Global music wires whose items must prove K-pop relevance, not just music relevance. */
export const KPOP_ONLY_SOURCES: readonly string[] = [
  "rss-billboard", // Billboard — US/global music desk
];

/** K-pop context words and headline names (substring form for the SQL mirror). */
export const KPOP_CONTEXT_KEYWORDS: readonly string[] = [
  "k-pop", "kpop", "케이팝", "한류", "韩流", "韩国", "韓國", "south korea", "korean idol",
  "bts", "blackpink", "aespa", "newjeans", "seventeen", "stray kids", "twice", "le sserafim",
  "enhypen", "ateez", "illit", "babymonster", "boynextdoor", "zerobaseone", "riize", "kiiikiii",
  "hearts2hearts", "nmixx", "itzy", "shinee", "red velvet", "g-dragon", "jungkook", "jung kook",
  "jimin", "jennie", "rosé", "jisoo", "lisa", "karina", "yuqi", "(g)i-dle", "exo", "nct", "txt",
];

/** The K-pop context words inside a text (the same rule the SQL mirror runs). */
export function kpopContextIn(text: string): string[] {
  const lower = text.toLowerCase();
  return KPOP_CONTEXT_KEYWORDS.filter((w) => keywordHit(w, lower));
}

/** K-pop evidence in a text: context words, or a name the lexicon/glossary actually recognises. */
export function hasKpopContext(text: string): boolean {
  return kpopContextIn(text).length > 0 || entitiesOf(text).size > 0 || glossaryNamesOf(text).size > 0;
}

export interface RelevanceVerdict {
  gated: boolean;
  pass: boolean;
  /** How it passed: a known entity, a music keyword, K-pop context, or not gated at all. */
  via: "exempt" | "entity" | "keyword" | "kpop" | null;
  keywords: string[];
}

/**
 * The gate over one item: `hasEntity` is the caller's entity evidence (direct path: the lexicon
 * subjects over title + summary; read layer: an entity: tag on the publication). Keyword evidence
 * counts in `titleText` only (the translated title + the original title): a music word that
 * appears just somewhere in the summary let pure screen items through (a variety piece whose
 * body happened to say "歌手"), while the headline is what the item actually is. Entity evidence
 * may come from the whole text — a named group or artist is strong wherever it appears.
 * `text` (title + summary) still feeds the entity/name scans for the K-pop-only branch.
 */
export function relevanceVerdict(sourceId: string, hasEntity: boolean, text: string, titleText: string = text): RelevanceVerdict {
  if (KPOP_ONLY_SOURCES.includes(sourceId)) {
    if (hasEntity) return { gated: true, pass: true, via: "entity", keywords: [] };
    const keywords = kpopContextIn(titleText);
    const pass = keywords.length > 0 || entitiesOf(titleText).size > 0 || glossaryNamesOf(titleText).size > 0;
    return { gated: true, pass, via: pass ? "kpop" : null, keywords };
  }
  if (!GATED_MEDIA_SOURCES.includes(sourceId)) return { gated: false, pass: true, via: "exempt", keywords: [] };
  if (hasEntity) return { gated: true, pass: true, via: "entity", keywords: [] };
  const keywords = musicKeywordsIn(titleText);
  return { gated: true, pass: keywords.length > 0, via: keywords.length ? "keyword" : null, keywords };
}

/**
 * Whether a displayed title is still untranslated Korean: it carries Hangul and not one Han
 * character (a translated title keeps at most a stray Korean name inside Chinese text). Empty
 * titles count as untranslated too. The read layer mirrors this in SQL (publication/pool.ts).
 */
export function untranslatedTitle(title: string | null | undefined): boolean {
  const t = (title ?? "").trim();
  if (!t) return true;
  return /[가-힣]/.test(t) && !/[一-鿿]/.test(t);
}
