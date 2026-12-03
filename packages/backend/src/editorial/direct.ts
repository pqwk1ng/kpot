// Direct wire judgement (KPOT, DIRECT_PUBLISH): the rule-based replacement for analyzeArticle.
// The only model call is literal translation (providers/wire-translate.ts): relevance is a rule
// gate, the Chinese title and summary are the translated original title and the collector's own
// excerpt with the industry glossary (industry/glossary.json) applied, and category / subjects /
// tags come from keyword and identity rules over the title and excerpt. The judgement is stored
// as an ordinary analysis with origin 'rule', so publication, the pool and the reports read it
// exactly like a model judgement — with score and selection left empty, because a wire does
// not rank.
import { readFileSync } from "node:fs";
import path from "node:path";
import { CATEGORIES, IDENTITY_LEXICON } from "@aihot/industry/taxonomy";
import { REPO_ROOT } from "../config.ts";
import { sql } from "../db.ts";
import { collapseWhitespace, decodeEntities, isChineseText, stripTags, truncate } from "../lib/text.ts";
import { translateWireText, type WireLanguage } from "../providers/wire-translate.ts";
import { normalizeTags } from "./vocabulary.ts";
import { DEDUP_WINDOW_MS, findDuplicate, glossaryViolations, noiseTitle, numericVerdict, relevanceVerdict, type DedupCandidate } from "./wire-quality.ts";

export const DIRECT_PROMPT_VERSION = "direct-1";

interface DirectInput {
  revision: number;
  title: string;
  excerpt: string | null;
  body_text: string | null;
  source_id: string;
  source_enabled: boolean;
  published_at: Date | null;
  discovered_at: Date;
  backfill: boolean;
}

async function loadInput(articleId: string): Promise<DirectInput | null> {
  const [row] = await sql<DirectInput[]>`
    SELECT a.revision, a.title, a.excerpt, a.body_text, a.source_id, s.enabled AS source_enabled,
      a.published_at, a.discovered_at, a.backfill
    FROM articles a JOIN sources s ON s.id = a.source_id WHERE a.id = ${articleId}`;
  return row ?? null;
}

/** Settles an article the wire will not publish, with the reason kept on the row for the admin. */
async function settleSkipped(articleId: string, revision: number, error: string): Promise<void> {
  await sql`UPDATE articles SET processing_state = 'skipped', processing_attempts = 0, processing_retry_at = NULL,
      processing_queued_at = NULL, processing_error = ${error}
    WHERE id = ${articleId} AND revision = ${revision}`;
}

// ── Glossary ────────────────────────────────────────────────────────────────────────────────

interface GlossaryEntry { standard: string; variants: string[] }

let glossaryCache: Array<{ variant: string; standard: string }> | null = null;

/** Variant → standard pairs from industry/glossary.json, longest variant first so longer names win. */
function glossaryPairs(): Array<{ variant: string; standard: string }> {
  if (glossaryCache) return glossaryCache;
  const file = JSON.parse(readFileSync(path.join(REPO_ROOT, "industry/glossary.json"), "utf8")) as { entries: GlossaryEntry[] };
  glossaryCache = file.entries
    .flatMap((e) => e.variants.map((variant) => ({ variant, standard: e.standard })))
    .filter((p) => p.variant && p.variant !== p.standard)
    .sort((a, b) => b.variant.length - a.variant.length);
  return glossaryCache;
}

/** After translation: no variant spelling of a name reaches the site; the standard one does. */
export function applyGlossary(text: string): string {
  let out = text;
  for (const { variant, standard } of glossaryPairs()) {
    if (out.includes(variant)) out = out.split(variant).join(standard);
  }
  return out;
}

// ── Language ────────────────────────────────────────────────────────────────────────────────

type Lang = WireLanguage | "zh" | "other";

/** The title's language from its script (articles.language is not populated by the collectors). */
export function detectTitleLanguage(title: string): Lang {
  if (isChineseText(title)) return "zh";
  const hangul = (title.match(/[\uac00-\ud7a3]/g) ?? []).length;
  if (hangul >= 2) return "ko";
  if (/[a-zA-Z]/.test(title)) return "en";
  return "other";
}

// ── Rules ───────────────────────────────────────────────────────────────────────────────────

/** Category keyword rules, in priority order: the first matching rule with the most hits wins. */
const CATEGORY_RULES: Array<{ key: string; tag: string; words: string[] }> = [
  { key: "awards", tag: "颁奖", words: ["award", "시상식", "대상", "수상", "골든디스크", "golden disc", "mama", "mma", "首尔歌谣", "颁奖", "获奖", "提名", "nominat"] },
  { key: "music-show", tag: "打歌舞台", words: ["music bank", "뮤직뱅크", "music core", "음악중심", "inkigayo", "인기가요", "m countdown", "엠카운트다운", "show champion", "쇼챔피언", "the show", "더쇼", "1위", "first win", "一位", "打歌"] },
  { key: "concerts", tag: "演唱会", words: ["concert", "콘서트", "world tour", "월드투어", "fan meeting", "팬미팅", "fan-con", "팬콘", "巡演", "演唱会", "见面会", "fanmeeting"] },
  { key: "sales", tag: "销量认证", words: ["초동", "hanteo", "한터", "판매량", "album sales", "million seller", "밀리언", "platinum", "certified", "riaa", "销量", "初动", "认证"] },
  { key: "charts", tag: "榜单纪录", words: ["billboard", "빌보드", "chart", "차트", "써클차트", "circle chart", "멜론", "melon", "spotify", "스포티파이", "oricon", "오리콘", "榜单", "纪录", "record"] },
  { key: "comeback", tag: "回归发行", words: ["comeback", "컴백", "new album", "새 앨범", "미니앨범", "정규앨범", "싱글 앨범", "digital single", "music video", "뮤직비디오", "teaser", "티저", "回归", "新专辑", "新单曲"] },
  { key: "screen", tag: "影视综艺", words: ["drama", "드라마", "variety", "예능", "综艺", "电视剧", "出演", "主演", "广播"] },
  { key: "announcements", tag: "官方公告", words: ["공지", "소속사", "contract", "계약", "statement", "公告", "声明", "合约", "解约"] },
];

/** Official first-hand sources' home category when no keyword matches: a chart's is charts, an agency's is its notices. */
const SOURCE_DEFAULT_CATEGORY: Record<string, string> = {
  "web-circle-chart": "charts",
  "web-sm-newsroom": "announcements",
  "web-yg-news": "announcements",
  "web-jyp-news": "announcements",
};

function classify(text: string, sourceId: string): { category: string | null; tag: string | null } {
  const lower = text.toLowerCase();
  let best: { key: string; tag: string; hits: number } | null = null;
  for (const rule of CATEGORY_RULES) {
    const hits = rule.words.filter((w) => lower.includes(w)).length;
    if (hits > 0 && (!best || hits > best.hits)) best = { key: rule.key, tag: rule.tag, hits };
  }
  if (best) return { category: best.key, tag: best.tag };
  const fallback = SOURCE_DEFAULT_CATEGORY[sourceId];
  if (fallback) {
    const rule = CATEGORY_RULES.find((r) => r.key === fallback)!;
    return { category: rule.key, tag: rule.tag };
  }
  return { category: null, tag: null };
}

/** Entities the material names, by the pack's identity lexicon (industry/taxonomy.ts). */
function subjectsOf(text: string): string[] {
  return IDENTITY_LEXICON.filter((e) => e.patterns.some((p) => p.test(text))).map((e) => e.id);
}

const ENTITY_NAMES: Record<string, string> = Object.fromEntries(IDENTITY_LEXICON.map((e) => [e.id, e.name]));

/** The summary a wire item carries: the feed's own excerpt, else the opening of the collected body. */
function summaryOf(input: DirectInput): string | null {
  const raw = input.excerpt ?? input.body_text;
  if (!raw) return null;
  const text = truncate(collapseWhitespace(decodeEntities(stripTags(raw))), 300, "…");
  return text || null;
}

export interface DirectResult {
  stale: boolean;
  /** A source disabled since collection: the article is settled without publishing. */
  skipped?: boolean;
  /** A quality gate held the item for review (wire_holds): settled, never published. */
  held?: boolean;
  /** The item duplicates a published wire card (wire_duplicates): settled, never published. */
  duplicate?: boolean;
}

/**
 * Judges one article by rule and stores the judgement. Throws when a needed translation fails, so
 * the job waits and retries (jobs/content.ts afterFailure) instead of publishing a raw title.
 */
export async function directAnalyzeArticle(articleId: string): Promise<DirectResult | null> {
  const input = await loadInput(articleId);
  if (!input) return null;
  if (!input.source_enabled) {
    await sql`UPDATE articles SET processing_state = 'skipped', processing_attempts = 0, processing_retry_at = NULL, processing_queued_at = NULL
              WHERE id = ${articleId} AND revision = ${input.revision}`;
    return { stale: false, skipped: true };
  }
  // Non-news pages (policies, terms, site furniture) settle here, whatever source carried them.
  if (noiseTitle(input.title)) {
    await settleSkipped(articleId, input.revision, "wire noise: non-news page title");
    return { stale: false, skipped: true };
  }
  const lang = detectTitleLanguage(input.title);
  let titleZh: string;
  if (lang === "zh") titleZh = collapseWhitespace(input.title);
  else if (lang === "en" || lang === "ko") {
    const translated = await translateWireText(input.title, lang, "title");
    if (translated === null) throw new Error("direct: no translation engine is configured");
    titleZh = applyGlossary(collapseWhitespace(translated));
    // Quality gates (editorial/wire-quality.ts): figures or names that did not survive translation
    // hold the item for a human instead of reaching the site wrong.
    const numbers = numericVerdict(input.title, titleZh);
    const missingNames = glossaryViolations(input.title, titleZh);
    if (numbers.mismatch || missingNames.length) {
      const reasons: string[] = [];
      if (numbers.mismatch) reasons.push("numeric mismatch");
      if (missingNames.length) reasons.push("glossary mismatch");
      await sql`INSERT INTO wire_holds (article_id, reason, detail)
        VALUES (${articleId}, ${reasons.join(" + ")}, ${sql.json({ onlyOriginal: numbers.onlyOriginal, onlyTranslated: numbers.onlyTranslated, glossary: missingNames } as never)})
        ON CONFLICT (article_id) DO NOTHING`;
      await settleSkipped(articleId, input.revision, `wire hold: ${reasons.join(" + ")}`);
      return { stale: false, skipped: true, held: true };
    }
  } else titleZh = collapseWhitespace(input.title);
  // One card per event: a near-identical report of an already-published item attaches to it as an
  // "also reported by" reference instead of a second card. Backfill never merges — history keeps
  // every report it collected.
  if (!input.backfill) {
    const selfAt = input.published_at ?? input.discovered_at;
    const candidates = await sql<DedupCandidate[]>`
      SELECT p.article_id AS "articleId", a.title, an.title_zh AS "titleZh", COALESCE(a.published_at, a.discovered_at) AS at
      FROM publications p JOIN articles a ON a.id = p.article_id
      LEFT JOIN LATERAL (SELECT title_zh FROM analyses WHERE article_id = a.id AND title_zh IS NOT NULL ORDER BY id DESC LIMIT 1) an ON true
      WHERE p.visibility = 'public' AND p.eligible AND a.id <> ${articleId}
        AND COALESCE(a.published_at, a.discovered_at) > ${new Date(selfAt.getTime() - DEDUP_WINDOW_MS)}`;
    const match = findDuplicate({ title: input.title, titleZh, at: selfAt }, candidates);
    if (match) {
      await sql`INSERT INTO wire_duplicates (article_id, canonical_article_id, similarity)
        VALUES (${articleId}, ${match.articleId}, ${match.similarity})
        ON CONFLICT (article_id) DO NOTHING`;
      await settleSkipped(articleId, input.revision, `wire duplicate of ${match.articleId}`);
      return { stale: false, skipped: true, duplicate: true };
    }
  }
  // The summary a wire item carries is the feed's own excerpt, translated like the title when it
  // is not already Chinese — a Korean excerpt under a Chinese title reads as a half-finished page.
  const rawSummary = summaryOf(input);
  let summary = rawSummary;
  if (rawSummary && (lang === "en" || lang === "ko") && !isChineseText(rawSummary)) {
    const translatedSummary = await translateWireText(truncate(rawSummary, 800, ""), lang, "summary", { title: input.title, titleZh });
    if (translatedSummary === null) throw new Error("direct: no translation engine is configured");
    summary = truncate(collapseWhitespace(applyGlossary(translatedSummary)), 300, "…");
  }
  const probe = `${input.title}\n${titleZh}\n${rawSummary ?? ""}\n${summary ?? ""}`;
  const titleProbe = `${input.title}\n${titleZh}`;
  const { category, tag } = classify(probe, input.source_id);
  const subjects = subjectsOf(probe);
  // Relevance gate (wire-quality.ts): a general-entertainment wire's item must touch the music
  // world — a known entity in the material or a music-industry keyword in the headline — or it
  // never publishes. Pure screen/actor/influencer news stops here; official sources are exempt.
  if (!relevanceVerdict(input.source_id, subjects.length > 0, probe, titleProbe).pass) {
    await settleSkipped(articleId, input.revision, "wire relevance: no entity or music keyword (gated media source)");
    return { stale: false, skipped: true };
  }
  const tags = normalizeTags([tag, ...subjects.map((id) => ENTITY_NAMES[id])].filter(Boolean) as string[]);
  const committed = await sql.begin(async (tx) => {
    const [current] = await tx<{ revision: number }[]>`SELECT revision FROM articles WHERE id = ${articleId} FOR UPDATE`;
    const stale = !current || current.revision !== input.revision;
    await tx`
      INSERT INTO analyses (article_id, input_revision, origin, model, prompt_version, receipt_ids, relevance, category, tags,
        subjects, title_zh, summary_zh, reason_zh, score, selected, output)
      VALUES (${articleId}, ${input.revision}, 'rule', NULL, ${DIRECT_PROMPT_VERSION}, '{}',
        'pass', ${category}, ${tags}, ${subjects}, ${titleZh}, ${summary}, NULL, NULL, false, ${tx.json({ direct: true } as never)})
      RETURNING id`;
    if (!stale) {
      await tx`UPDATE articles SET processing_state = 'analyzed', processing_error = NULL WHERE id = ${articleId}`;
    }
    return { stale };
  });
  return committed;
}

/** The category keys the rules can produce (for tests and the log line). */
export const DIRECT_CATEGORIES = CATEGORIES.map((c) => c.key);
