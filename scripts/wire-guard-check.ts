// Guard dry-run (KPOT point 3): run the wire quality gates (numeric + glossary, editorial/
// wire-quality.ts) over every stored (original title, title_zh) pair and report what would be held.
// Read-only. Note the corpus: stored title_zh values are model-written headlines, which rewrite
// more freely than the wire's literal machine translation — hold rates here are an upper bound.
//   node --env-file=.env scripts/wire-guard-check.ts
import { closeDb, sql } from "@aihot/backend/db";
import { glossaryViolations, numericVerdict } from "@aihot/backend/editorial/wire-quality";

interface Pair { id: string; title: string; title_zh: string; origin: string }

try {
  const [{ empty }] = await sql<{ empty: number }[]>`
    SELECT count(DISTINCT a.id)::int AS empty FROM articles a JOIN analyses an ON an.article_id = a.id AND btrim(an.title_zh) = ''`;
  const pairs = await sql<Pair[]>`
    SELECT DISTINCT ON (a.id) a.id, a.title, an.title_zh, an.origin
    FROM articles a JOIN analyses an ON an.article_id = a.id AND an.title_zh IS NOT NULL AND btrim(an.title_zh) <> ''
    ORDER BY a.id, an.id DESC`;
  console.log(`（另有 ${empty} 条 title_zh 为空的分析，不构成标题对，已排除）`);
  let numeric = 0;
  let glossary = 0;
  const examples: string[] = [];
  for (const p of pairs) {
    const numbers = numericVerdict(p.title, p.title_zh);
    const missing = glossaryViolations(p.title, p.title_zh);
    if (numbers.mismatch) numeric += 1;
    if (missing.length) glossary += 1;
    if ((numbers.mismatch || missing.length) && examples.length < 20) {
      examples.push(
        `- [${p.origin}] ${p.id}\n  原：${p.title}\n  译：${p.title_zh}\n  → 数字 原有[${numbers.onlyOriginal.join(", ")}] 译有[${numbers.onlyTranslated.join(", ")}]；词典缺失[${missing.join(", ")}]`,
      );
    }
  }
  console.log(`# 守卫干跑：${pairs.length} 对存量标题`);
  console.log(`数字/日期不一致（会 hold）：${numeric}（${pairs.length ? Math.round((numeric / pairs.length) * 1000) / 10 : 0}%）`);
  console.log(`词典名缺失（会 hold）：${glossary}`);
  console.log(`任一命中：${pairs.filter((p) => numericVerdict(p.title, p.title_zh).mismatch || glossaryViolations(p.title, p.title_zh).length).length}`);
  console.log("");
  console.log("## 命中示例（最多 20）");
  console.log(examples.length ? examples.join("\n") : "- 无");
} finally {
  await closeDb();
}
