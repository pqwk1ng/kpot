// Wire translation (KPOT direct mode): the Chinese for a title or a short summary, translated
// literally — no rewriting, no selecting, no scoring. Two engines, in order:
//   1. a self-hosted Argos endpoint when ARGOS_TRANSLATE_URL is configured (deploy/argos);
//   2. the deployment's chat model through the normal receipted path (providers/llm.ts), default
//      the free GLM-4-Flash-250414 preset — WIRE_TRANSLATE_MODEL names another registered preset.
//      (Measured 2026-12-03 on 20 real Korean headlines: 4.7 Flash drowned in 429s — concurrency
//      ~1 plus the account rate limit — while 4 Flash translated all 26 samples with 3 numeric
//      slips, each caught by the wire guards and held rather than published.)
// Argos alone could not do Korean (no ko→zh pack; the ko→en→zh two-hop collapsed on a test set
// of 18 real headlines), so the model engine is the production default (Wave, 2026-12-03).
// Results are cached in the title_translations table under a versioned hash, so no text is ever
// translated twice, across restarts and across the two engines.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { argosTranslateUrl, credential, REPO_ROOT } from "../config.ts";
import { sql } from "../db.ts";
import { chatJson, MODELS } from "./llm.ts";

export type WireLanguage = "en" | "ko";
export type WireTextKind = "title" | "summary";

const memory = new Map<string, string>();
const MEMORY_MAX = 2000;

function hashOf(from: WireLanguage, kind: WireTextKind, text: string, anchorTitleZh?: string): string {
  return createHash("sha256").update(`wire-zh-v2\n${from}\n${kind}\n${text}\n${anchorTitleZh ?? ""}`).digest("hex");
}

function remember(hash: string, translated: string): string {
  if (memory.size >= MEMORY_MAX) memory.delete(memory.keys().next().value!);
  memory.set(hash, translated);
  return translated;
}

// ── Glossary hints ──────────────────────────────────────────────────────────────────────────
// The names this text actually carries, from industry/glossary.json: the translator is told the
// standard Chinese form up front, and direct.ts still normalises variants afterwards.

interface GlossaryEntry { standard: string; variants: string[] }

let glossaryCache: GlossaryEntry[] | null = null;

function glossaryHints(text: string): string[] {
  if (!glossaryCache) {
    const file = JSON.parse(readFileSync(path.join(REPO_ROOT, "industry/glossary.json"), "utf8")) as { entries: GlossaryEntry[] };
    glossaryCache = file.entries;
  }
  const lower = text.toLowerCase();
  return glossaryCache
    .filter((e) => e.variants.some((v) => v && lower.includes(v.toLowerCase())))
    .map((e) => e.standard);
}

const Output = z.object({ t: z.string() });

function systemFor(kind: WireTextKind, from: WireLanguage, hints: string[], anchor?: { title: string; titleZh: string }): string {
  const source = from === "ko" ? "韩文" : "英文";
  const what = kind === "title" ? "新闻标题" : "新闻摘要";
  const lines = [
    `你是专业译者。把用户给出的${source}${what}翻译成简体中文，只输出译文本身：不要解释、不要加「译文：」之类的标注、不要加引号、不要残留原文语言的词句。`,
    "逐句直译：不增删信息，不改写成另一条新闻，不补充原文没有的背景；语气和信息量与原文一致。",
    // Name rule (tightened 2026-12-03): free-styling a Chinese form for a romanised Korean name
    // put the wrong actor on the page — the summary of a Gong Myoung drama item rendered him
    // 孔刘 (Gong Yoo) and its Han Hyo Joo became 韩艺瑟. Only glossary-standard names get a
    // Chinese form; every other romanised Korean name stays romanised. Never guess a person.
    "人名、团体名：本站词典给出统一写法的（见文末）必须用统一写法；其余罗马字写法的韩国人名一律保留罗马字原文，不要猜测、不要音译成汉字——把人名猜成另一位艺人是最严重的错误。英文人名保留英文。数字、日期、名次、金额原样保留，不得丢弃或改动。",
    "榜单、奖项、节目名用中文通行译法；没有通行译法的保留原文。作品名有通行中文译名时用译名，没有时保留原文。",
    "韩元金额单位按原样换算：一억=1亿，一조=1万亿，例如「1조원」译作「1万亿韩元」、「6억」译作「6亿韩元」，不得把单位算错或省略。",
    "译文里不得残留任何韩文字母或韩文单词；原文的节目/栏目名也要译出或用通行译名，不要原样搬运。",
  ];
  if (anchor) lines.push(`同一条新闻的标题已定译为：「${anchor.titleZh}」（原题：「${anchor.title}」）。摘要里出现的人名、团体名、作品名必须与标题的写法完全一致，不得换成别的写法或别的人。`);
  if (hints.length) lines.push(`以下名称在本站统一写作：${hints.join("、")}。原文出现这些名称时请用统一写法。`);
  return lines.join("\n");
}

/** The model's plain-text answer, unwrapped: fences, a leading 译文 label and wrapping quotes go. */
function unwrap(content: string): string {
  let t = content.trim();
  const fence = /^```(?:\w+)?\s*([\s\S]*?)\s*```$/.exec(t);
  if (fence) t = fence[1]!.trim();
  t = t.replace(/^译文\s*[:：]\s*/, "");
  if (t.length >= 2 && ((t.startsWith("“") && t.endsWith("”")) || (t.startsWith('"') && t.endsWith('"')))) t = t.slice(1, -1).trim();
  return t;
}

async function viaModel(text: string, from: WireLanguage, kind: WireTextKind, anchor?: { title: string; titleZh: string }): Promise<string> {
  const wanted = process.env.WIRE_TRANSLATE_MODEL;
  const model = wanted && MODELS[wanted] ? wanted : "zhipu-glm-4-flash";
  const res = await chatJson({
    model,
    purpose: "wire_translate",
    subject: `wire:${from}:${kind}:${createHash("sha256").update(text).digest("hex").slice(0, 16)}`,
    promptVersion: "wire-translate-4",
    system: systemFor(kind, from, glossaryHints(text), anchor),
    user: text,
    schema: Output,
    // Plain text, not JSON: a translated headline carries quotes of its own, and asking a small
    // model to JSON-escape them produced unusable output on real titles (2026-12-03 sample).
    json: false,
    parse: (content) => ({ t: unwrap(content) }),
    temperature: 0,
    maxTokens: Math.min(4000, Math.ceil(text.length * 2) + 200),
    timeoutMs: 120_000,
  });
  const translated = res.data.t.trim();
  if (!translated) throw new Error("wire translate: empty result");
  return translated;
}

async function viaArgos(text: string, from: WireLanguage): Promise<string> {
  const base = argosTranslateUrl();
  const res = await fetch(`${base}/translate`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text, from, to: "zh" }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`argos translate HTTP ${res.status}`);
  const body = (await res.json()) as { translated?: unknown };
  if (typeof body.translated !== "string" || body.translated.trim() === "") throw new Error("argos translate: empty result");
  return body.translated.trim();
}

/** Whether any translation engine is configured (an Argos endpoint, or a key for the default model). */
export function wireTranslateConfigured(): boolean {
  if (argosTranslateUrl()) return true;
  const wanted = process.env.WIRE_TRANSLATE_MODEL;
  const preset = (wanted && MODELS[wanted]) || MODELS["zhipu-glm-4-flash"]!;
  return !!credential("models", preset.apiKeyEnv);
}

/**
 * The Chinese for one title or summary, or null when no engine is configured. Throws when an
 * engine is configured but fails, so the caller waits and retries instead of publishing the
 * untranslated text (jobs/content.ts afterFailure owns the backoff).
 */
export async function translateWireText(text: string, from: WireLanguage, kind: WireTextKind, anchor?: { title: string; titleZh: string }): Promise<string | null> {
  const source = text.trim();
  if (!source) return source;
  if (!wireTranslateConfigured()) return null;
  const hash = hashOf(from, kind, source, anchor?.titleZh);
  const hit = memory.get(hash);
  if (hit !== undefined) return hit;
  const [row] = await sql<{ translated: string }[]>`SELECT translated FROM title_translations WHERE hash = ${hash}`;
  if (row) return remember(hash, row.translated);
  const translated = argosTranslateUrl() ? await viaArgos(source, from) : await viaModel(source, from, kind, anchor);
  await sql`INSERT INTO title_translations (hash, source_lang, target_lang, source_text, translated)
            VALUES (${hash}, ${from}, 'zh', ${source}, ${translated}) ON CONFLICT (hash) DO NOTHING`;
  return remember(hash, translated);
}
