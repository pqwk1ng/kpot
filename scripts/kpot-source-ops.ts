// KPOT source operations (six-point quality pass, 2026-11-29): tighten the official first-hand
// sources to the fastest cadence the framework allows (interval floor is 1 minute; 5 for the
// agencies and the chart, 10 for the Yonhap wire — fast enough that the wait is minutes, gentle
// enough not to hammer small official sites), and arm the JYP IR board's noise filter with the
// boilerplate markers from editorial/wire-quality.ts. Goes through the admin's updateSource so
// every change carries an audit actor and reason. Run inside the api container (DATABASE_URL set):
//   node scripts/kpot-source-ops.ts
import { closeDb, sql } from "@aihot/backend/db";
import { installModules } from "@aihot/backend/modules";
import { updateSource } from "@aihot/backend/admin/sources";
import { JYP_IR_DROP_MARKERS } from "@aihot/backend/editorial/wire-quality";
import { SERVER_MODULES } from "@aihot/site/modules/server";

installModules(SERVER_MODULES);
try {
  const changes: Array<{ id: string; interval: number }> = [
    { id: "web-sm-newsroom", interval: 5 },
    { id: "web-yg-news", interval: 5 },
    { id: "web-jyp-news", interval: 5 },
    { id: "web-circle-chart", interval: 5 },
    { id: "rss-yonhap", interval: 10 },
  ];
  for (const c of changes) {
    const [row] = await sql<{ updated_at: Date; config: Record<string, unknown> }[]>`SELECT updated_at, config FROM sources WHERE id = ${c.id}`;
    if (!row) { console.log(`${c.id}: NOT FOUND`); continue; }
    const patch: Record<string, unknown> = { interval_minutes: c.interval };
    if (c.id === "web-jyp-news") {
      patch.config = { ...row.config, ingestNoiseFilter: { dropMarkers: JYP_IR_DROP_MARKERS } };
    }
    const after = await updateSource(c.id, { patch, version: row.updated_at.toISOString(), reason: "KPOT 六点质量改进：官方源提速 + JYP 噪声过滤" }, "aeri-quality-pass") as { interval_minutes: number } | null;
    console.log(`${c.id}: interval -> ${after?.interval_minutes}${c.id === "web-jyp-news" ? ", ingestNoiseFilter armed" : ""}`);
  }
} finally {
  await closeDb();
}
