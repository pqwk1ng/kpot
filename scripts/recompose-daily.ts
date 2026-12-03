// Recompose one wire daily by rule (KPOT): replaces an existing issue as a revision, e.g. when
// the morning issue was still assembled by the retired model pipeline. Run inside the worker
// container (production env):
//   docker exec aihot-worker-1 node scripts/recompose-daily.ts 2026-12-03 "reason for the revision"
import { closeDb } from "@aihot/backend/db";
import { composeWireDaily } from "@aihot/backend/reports/wire-daily";

const date = process.argv[2];
const reason = process.argv[3] ?? "manual recompose";
if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
  console.error("usage: recompose-daily.ts YYYY-MM-DD [reason]");
  process.exit(2);
}
try {
  const result = await composeWireDaily(date, reason);
  console.log(JSON.stringify(result));
} finally {
  await closeDb();
}
