// Source health check (KPOT): per enabled source — last successful fetch, last item, error state.
// Flags anything erroring or silent for over 24h. Read-only; prints Markdown.
//   node --env-file=.env scripts/source-health.ts
import { closeDb, sql } from "@aihot/backend/db";

interface Row {
  id: string; name: string; kind: string; health: string; fail_count: number;
  last_ok_at: Date | null; last_error: string | null; created_at: Date;
  last_item_at: Date | null; items_24h: number;
}

const now = Date.now();
const hours = (d: Date | null) => (d ? Math.round(((now - d.getTime()) / 3600_000) * 10) / 10 : null);

try {
  const rows = await sql<Row[]>`
    SELECT s.id, s.name, s.kind, s.health, s.fail_count, s.last_ok_at, left(s.last_error, 120) AS last_error, s.created_at,
      (SELECT max(a.discovered_at) FROM articles a WHERE a.source_id = s.id) AS last_item_at,
      (SELECT count(*)::int FROM articles a WHERE a.source_id = s.id AND a.discovered_at > now() - interval '24 hours') AS items_24h
    FROM sources s WHERE s.enabled ORDER BY s.name`;
  const flagged: Array<{ row: Row; flags: string[] }> = [];
  console.log(`# 信源健康 ${new Date(now).toISOString()}`);
  console.log("");
  console.log("| 信源 | 健康 | 连续失败 | 最近成功抓取 | 距今(h) | 最近条目 | 距今(h) | 24h条目 | 标记 |");
  console.log("|---|---|---:|---|---:|---|---:|---:|---|");
  for (const r of rows) {
    const flags: string[] = [];
    if (r.health === "failing") flags.push("FAILING");
    if (r.health === "degraded") flags.push("DEGRADED");
    const okAge = hours(r.last_ok_at);
    if (okAge === null || okAge > 24) flags.push("NO-OK>24h");
    const itemAge = hours(r.last_item_at);
    if ((itemAge === null || itemAge > 24) && now - r.created_at.getTime() > 24 * 3600_000) flags.push("SILENT>24h");
    if (flags.length) flagged.push({ row: r, flags });
    console.log(`| ${r.name}（${r.id}） | ${r.health} | ${r.fail_count} | ${r.last_ok_at?.toISOString() ?? "—"} | ${okAge ?? "—"} | ${r.last_item_at?.toISOString() ?? "—"} | ${itemAge ?? "—"} | ${r.items_24h} | ${flags.join(" ") || "—"} |`);
  }
  console.log("");
  console.log(`## 需关注（${flagged.length}）`);
  for (const { row, flags } of flagged) {
    console.log(`- ${row.name}（${row.id}）[${flags.join(", ")}]${row.last_error ? `：${row.last_error}` : ""}`);
  }
  if (!flagged.length) console.log("- 无");
} finally {
  await closeDb();
}
