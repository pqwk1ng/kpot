// Gate dry-run (KPOT, Wave 2026-11-29): run the wire display gates (relevance for gated media
// sources + untranslated-title, editorial/wire-quality.ts) over the items the pool currently
// lists, and report what would stop reaching 刚下锅 — blocked items in full, borderline passes
// (a keyword found only in the summary; since 2026-12-03 keyword evidence counts in titles
// only, so this section should stay empty) and borderline blocks (the identity lexicon finds an
// entity in the text that the stored tags/subjects missed) listed apart. Read-only.
//   node --env-file=.env scripts/wire-gate-dryrun.ts
import { closeDb, sql } from "@aihot/backend/db";
import { SELECTION } from "@aihot/industry/selection";
import { IDENTITY_LEXICON } from "@aihot/industry/taxonomy";
import { GATED_MEDIA_SOURCES, KPOP_ONLY_SOURCES, musicKeywordsIn, relevanceVerdict, untranslatedTitle } from "@aihot/backend/editorial/wire-quality";

interface Row {
  id: string;
  source_id: string;
  source_name: string;
  title: string;
  original_title: string | null;
  summary: string | null;
  tags: string[];
}

const lexiconHit = (text: string) => IDENTITY_LEXICON.some((e) => e.patterns.some((p) => p.test(text)));

try {
  const rows = await sql<Row[]>`
    SELECT p.article_id AS id, p.source_id, s.name AS source_name, p.title, p.original_title, p.summary, p.tags
    FROM publications p JOIN sources s ON s.id = p.source_id
    WHERE p.visibility = 'public' AND p.eligible AND (p.score IS NULL OR p.score >= ${SELECTION.browseFloor})
    ORDER BY p.timeline_at DESC`;
  console.log(`# 闸门干跑：当前刚下锅在架 ${rows.length} 条`);

  // Gate 1: untranslated titles.
  const untranslated = rows.filter((r) => untranslatedTitle(r.title));
  console.log(`\n## 未译标题闸：将挡下 ${untranslated.length} 条`);
  for (const r of untranslated) console.log(`- [${r.source_name}] ${r.title}`);

  // Gate 2: relevance for gated media sources.
  const gated = rows.filter((r) => GATED_MEDIA_SOURCES.includes(r.source_id));
  const blocked: Row[] = [];
  const summaryOnly: Array<{ r: Row; keywords: string[] }> = [];
  const lexiconMissed: Row[] = [];
  let viaEntity = 0;
  let viaKeyword = 0;
  for (const r of gated) {
    const text = `${r.title} ${r.original_title ?? ""} ${r.summary ?? ""}`;
    const head = `${r.title} ${r.original_title ?? ""}`;
    const v = relevanceVerdict(r.source_id, r.tags.some((t) => t.startsWith("entity:")), text, head);
    if (!v.pass) {
      blocked.push(r);
      if (lexiconHit(text)) lexiconMissed.push(r);
    } else if (v.via === "entity") viaEntity += 1;
    else if (v.via === "keyword") {
      viaKeyword += 1;
      if (musicKeywordsIn(head).length === 0) summaryOnly.push({ r, keywords: v.keywords });
    }
  }
  console.log(`\n## 题材闸：泛娱乐源在架 ${gated.length} 条（实体放行 ${viaEntity}、关键词放行 ${viaKeyword}、拦截 ${blocked.length}）`);
  console.log(`### 拦截清单（${blocked.length}）`);
  for (const r of blocked) console.log(`- [${r.source_name}] ${r.title}｜原题：${r.original_title ?? "—"}`);
  console.log(`\n### 存疑放行：只靠摘要里的关键词过闸（${summaryOnly.length}）`);
  for (const { r, keywords } of summaryOnly) console.log(`- [${r.source_name}] ${r.title}（命中：${keywords.join("、")}）`);
  console.log(`\n### 存疑拦截：词典能在正文里认出实体、但存量标签/ subjects 没标（${lexiconMissed.length}）`);
  for (const r of lexiconMissed) console.log(`- [${r.source_name}] ${r.title}｜原题：${r.original_title ?? "—"}`);

  // Gate 3: K-pop-only for global music wires (Billboard) — music keywords alone do not pass.
  const strict = rows.filter((r) => KPOP_ONLY_SOURCES.includes(r.source_id));
  const strictBlocked: Row[] = [];
  let strictPassed = 0;
  for (const r of strict) {
    const text = `${r.title} ${r.original_title ?? ""} ${r.summary ?? ""}`;
    const head = `${r.title} ${r.original_title ?? ""}`;
    const v = relevanceVerdict(r.source_id, r.tags.some((t) => t.startsWith("entity:")), text, head);
    if (v.pass) strictPassed += 1;
    else strictBlocked.push(r);
  }
  console.log(`\n## K-pop 严闸：全球音乐源在架 ${strict.length} 条（放行 ${strictPassed}、拦截 ${strictBlocked.length}）`);
  for (const r of strictBlocked) console.log(`- [${r.source_name}] ${r.title}｜原题：${r.original_title ?? "—"}`);
} finally {
  await closeDb();
}
