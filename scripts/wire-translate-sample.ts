// Translation sample check (KPOT, Wave 2026-12-03): translate a bounded sample of real Korean
// titles (and a few excerpts) through the production wire translation path and print original vs
// translation side by side, with the numeric/glossary guard verdicts attached. Human judgement
// reads the printout; the guards only flag. Run inside the worker container (production env):
//   docker exec aihot-worker-1 node scripts/wire-translate-sample.ts [titles] [summaries]
import { closeDb, sql } from "@aihot/backend/db";
import { translateWireText } from "@aihot/backend/providers/wire-translate";
import { glossaryViolations, numericVerdict } from "@aihot/backend/editorial/wire-quality";

const titleCount = Number(process.argv[2] ?? 20);
const summaryCount = Number(process.argv[3] ?? 6);

interface Row { id: string; source: string; title: string; excerpt: string | null }

try {
  const rows = await sql<Row[]>`
    SELECT a.id, s.name AS source, a.title, a.excerpt
    FROM articles a JOIN sources s ON s.id = a.source_id
    WHERE a.title ~ '[가-힣]' AND a.discovered_at > now() - interval '7 days'
    ORDER BY a.discovered_at DESC LIMIT ${titleCount}`;
  console.log(`# 翻译样本：${rows.length} 条韩文标题`);
  let numBad = 0;
  let nameBad = 0;
  for (const r of rows) {
    let zh: string | null;
    try {
      zh = await translateWireText(r.title, "ko", "title");
    } catch (error) {
      console.log(`\n- [${r.source}] 原：${r.title}\n  ✗ 翻译失败：${String(error).slice(0, 160)}`);
      numBad += 1;
      continue;
    }
    const numbers = numericVerdict(r.title, zh ?? "");
    const names = glossaryViolations(r.title, zh ?? "");
    if (numbers.mismatch) numBad += 1;
    if (names.length) nameBad += 1;
    console.log(`\n- [${r.source}] 原：${r.title}`);
    console.log(`  译：${zh}`);
    if (numbers.mismatch) console.log(`  ⚠ 数字不一致 原${JSON.stringify(numbers.onlyOriginal)} 译${JSON.stringify(numbers.onlyTranslated)}`);
    if (names.length) console.log(`  ⚠ 词典名缺失：${names.join("、")}`);
  }
  console.log(`\n# 数字不一致 ${numBad}/${rows.length}，词典名缺失 ${nameBad}/${rows.length}`);

  const withExcerpt = rows.filter((r) => r.excerpt && r.excerpt.trim().length > 30).slice(0, summaryCount);
  console.log(`\n# 摘要样本：${withExcerpt.length} 条`);
  for (const r of withExcerpt) {
    let zh: string | null;
    try {
      zh = await translateWireText(r.excerpt!.slice(0, 800), "ko", "summary");
    } catch (error) {
      console.log(`\n- [${r.source}] 摘要翻译失败：${String(error).slice(0, 160)}`);
      continue;
    }
    console.log(`\n- [${r.source}] 原：${r.excerpt!.slice(0, 200)}`);
    console.log(`  译：${zh}`);
  }
} finally {
  await closeDb();
}
