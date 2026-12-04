// Daily coverage ledger (KPOT): for one Beijing day, which enabled sources produced items and
// which produced nothing — so a gap is a number, not a feeling. Read-only; prints Markdown.
//   node --env-file=.env scripts/coverage-ledger.ts [YYYY-MM-DD]   (default: yesterday, Beijing)
import { closeDb, sql } from "@aihot/backend/db";
import { addDays, beijingDate, beijingMidnight } from "@aihot/contracts/time";

/** Holes known outside the numbers: sources that cannot produce until something else changes.
 * Mirror of the list kept in ~/workspace/kpot/SOURCES_NOTES.md — keep the two in step. */
const KNOWN_HOLES: Array<[string, string]> = [
  ["HYBE 官网", "JS 单页应用，静态抓取读不到新闻列表，已停用；待 Jina 读取或境外出口方案"],
  ["官方 YouTube 频道 ×37", "已核实入库并启用，但广州服务器无境外出口，抓取被 SSRF 守卫拦截（Blocked private address）；待服务器出口/迁移"],
  ["Koreaboo", "degraded：同机 curl 可达，应用内 Node 抓取被 Cloudflare 按 TLS 指纹拦截"],
  ["allkpop", "403，未接入"],
  ["停用 SPA 官网 ×7", "Hanteo / MAMA / Golden Disc / Mnet Plus / MBC 音乐中心 / Melon MMA 等：JS 空壳，静态抓取无列表，已停用"],
];

const arg = process.argv[2];
const day = arg ?? addDays(beijingDate(Date.now()), -1);
if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) { console.error("usage: coverage-ledger.ts [YYYY-MM-DD]"); process.exit(1); }
const from = beijingMidnight(day);
const to = new Date(from.getTime() + 24 * 3600_000);

interface Row {
  id: string; name: string; kind: string; health: string;
  items: number; runs: number; failed_runs: number; found: number;
  last_item_at: Date | null;
}

try {
  const rows = await sql<Row[]>`
    SELECT s.id, s.name, s.kind, s.health,
      (SELECT count(*)::int FROM articles a WHERE a.source_id = s.id AND a.discovered_at >= ${from} AND a.discovered_at < ${to}) AS items,
      (SELECT count(*)::int FROM fetch_runs f WHERE f.source_id = s.id AND f.started_at >= ${from} AND f.started_at < ${to}) AS runs,
      (SELECT count(*)::int FROM fetch_runs f WHERE f.source_id = s.id AND f.started_at >= ${from} AND f.started_at < ${to} AND f.status = 'failed') AS failed_runs,
      (SELECT coalesce(sum(f.found_count), 0)::int FROM fetch_runs f WHERE f.source_id = s.id AND f.started_at >= ${from} AND f.started_at < ${to}) AS found,
      (SELECT max(a.discovered_at) FROM articles a WHERE a.source_id = s.id) AS last_item_at
    FROM sources s WHERE s.enabled ORDER BY items DESC, s.name`;
  const produced = rows.filter((r) => r.items > 0);
  const silent = rows.filter((r) => r.items === 0);
  console.log(`# 覆盖台账 ${day}（北京时间）`);
  console.log(`启用信源 ${rows.length} 条：产出 ${produced.length} 条，共 ${produced.reduce((n, r) => n + r.items, 0)} 条新内容；零产出 ${silent.length} 条。`);
  console.log("");
  console.log("| 信源 | 类型 | 当日条目 | 抓取轮次 | 失败轮次 | 列表命中 | 最近一条 |");
  console.log("|---|---|---:|---:|---:|---:|---|");
  for (const r of rows) {
    console.log(`| ${r.name}（${r.id}） | ${r.kind} | ${r.items} | ${r.runs} | ${r.failed_runs} | ${r.found} | ${r.last_item_at ? r.last_item_at.toISOString() : "—"} |`);
  }
  console.log("");
  console.log(`## 零产出（${silent.length}）`);
  for (const r of silent) console.log(`- ${r.name}（${r.id}）：健康=${r.health}，当日抓取 ${r.runs} 轮（失败 ${r.failed_runs}），列表命中 ${r.found}`);
  console.log("");
  console.log("## 已知窟窿（台账之外，长期项）");
  for (const [name, why] of KNOWN_HOLES) console.log(`- ${name}：${why}`);
} finally {
  await closeDb();
}
