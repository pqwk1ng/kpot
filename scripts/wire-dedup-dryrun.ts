// Dedup + noise dry-run (KPOT point 4): replay the stored article corpus in time order through the
// wire's near-duplicate match (editorial/wire-quality.ts) and the noise rules, and report what
// would have merged or been blocked — for eyeball review before the direct path ever runs.
// Read-only; nothing is written.
//   node --env-file=.env scripts/wire-dedup-dryrun.ts
import { closeDb, sql } from "@aihot/backend/db";
import {
  JYP_IR_DROP_MARKERS, findDuplicate, noiseTitle, titleSimilarity,
  type DedupCandidate,
} from "@aihot/backend/editorial/wire-quality";

interface Row {
  id: string; source_id: string; source_name: string; title: string; title_zh: string | null; excerpt: string | null;
  published_at: Date | null; discovered_at: Date; backfill: boolean;
}

try {
  const rows = await sql<Row[]>`
    SELECT a.id, a.source_id, s.name AS source_name, a.title, an.title_zh, a.excerpt, a.published_at, a.discovered_at, a.backfill
    FROM articles a JOIN sources s ON s.id = a.source_id
    LEFT JOIN LATERAL (SELECT title_zh FROM analyses WHERE article_id = a.id AND title_zh IS NOT NULL AND btrim(title_zh) <> '' ORDER BY id DESC LIMIT 1) an ON true
    ORDER BY COALESCE(a.published_at, a.discovered_at), a.id`;
  const canonicals: DedupCandidate[] = [];
  const byId = new Map(rows.map((r) => [r.id, r]));
  const merges: Array<{ dup: Row; canonical: Row; similarity: number }> = [];
  let considered = 0;
  for (const r of rows) {
    if (r.backfill) continue; // history never merges, as in production
    considered += 1;
    const at = r.published_at ?? r.discovered_at;
    const match = findDuplicate({ title: r.title, titleZh: r.title_zh, at }, canonicals);
    if (match) merges.push({ dup: r, canonical: byId.get(match.articleId)!, similarity: match.similarity });
    else canonicals.push({ articleId: r.id, title: r.title, titleZh: r.title_zh, at });
  }
  const groups = new Map<string, number>();
  for (const m of merges) groups.set(m.canonical.id, (groups.get(m.canonical.id) ?? 0) + 1);

  const noiseGlobal = rows.filter((r) => noiseTitle(r.title));
  const jypNoise = rows.filter((r) => r.source_id === "web-jyp-news"
    && JYP_IR_DROP_MARKERS.some((m) => `${r.title}\n${r.excerpt ?? ""}`.toLowerCase().includes(m.toLowerCase())));

  console.log(`# 去重 + 噪声干跑：存量 ${rows.length} 条（非 backfill ${considered} 条参与去重）`);
  console.log(`会被合并：${merges.length} 条，涉及 ${groups.size} 张卡（合并率 ${considered ? Math.round((merges.length / considered) * 1000) / 10 : 0}%）`);
  console.log(`全局噪声标题命中：${noiseGlobal.length} 条；JYP IR 样板命中：${jypNoise.length} 条`);
  console.log("");
  console.log("## 合并示例（最多 20）");
  for (const m of merges.slice(0, 20)) {
    console.log(`- 相似度 ${m.similarity.toFixed(2)}（复核值 ${titleSimilarity(m.dup.title, m.canonical.title).toFixed(2)}）`);
    console.log(`  留：[${m.canonical.source_name}] ${m.canonical.title}`);
    console.log(`  并：[${m.dup.source_name}] ${m.dup.title}`);
  }
  if (!merges.length) console.log("- 无");
  console.log("");
  console.log("## 噪声示例");
  for (const r of [...noiseGlobal, ...jypNoise].slice(0, 20)) console.log(`- [${r.source_name}] ${r.title}`);
  if (!noiseGlobal.length && !jypNoise.length) console.log("- 无");
} finally {
  await closeDb();
}
