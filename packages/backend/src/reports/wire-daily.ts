// The wire daily (KPOT, DIRECT_PUBLISH): 今日一锅 assembled by rule from the wire itself — no model
// writes or chooses anything. The issue dated D carries the previous Beijing calendar day
// (00:00–24:00): every public, eligible, non-backfill publication in that window, grouped into the
// pack's sections by the category the direct judgement gave it, capped per section with the
// overflow carried as flashes. The newest first-hand item leads; the next three are the highlights.
// The content shape is the daily's own (reports/compose.ts), so every reader of an issue — the
// daily page, the archive, the feeds — reads a wire issue exactly like a composed one.
import { REPORTS } from "@aihot/site";
import { addDays, beijingAt, beijingDate, beijingTime } from "@aihot/contracts/time";
import { sql } from "../db.ts";
import { isRelease } from "../editorial/vocabulary.ts";
import { emit } from "../modules.ts";
import { PUBLIC_ITEM_COLUMNS } from "../publication/items.ts";
import { wireDisplayGate } from "../publication/pool.ts";
import { representativePriority } from "../publication/representative.ts";
import { sectionKeyOf, SECTIONS, type DailyEntry } from "./edition.ts";

export const WIRE_REPORT_VERSION = "wire-1";
/** A section of the wire daily carries at most this many entries in full; the rest are flashes. */
const PER_SECTION = 8;
/** Flashes after the sections, newest first. */
const FLASH_MAX = 12;
const HIGHLIGHTS = 3;

interface WireRow {
  id: string; title: string; summary: string | null; url: string; category: string | null; tags: string[];
  published_at: Date | null;
  first_party: boolean; wire_at: Date;
  source_id: string; source_name: string; source_kind: string; source_tier: string;
}

function roleOf(kind: string, official: boolean): string {
  if (official) return kind === "x_search" ? "X·官方" : "官方";
  if (kind === "x_search") return "X·KOL";
  if (kind === "mp_account") return "公众号";
  return "媒体";
}

const toEntry = (r: WireRow): DailyEntry => {
  const official = representativePriority({ source_tier: r.source_tier }) < 3;
  return {
    itemId: r.id, factId: null, storyPublicId: null, title: r.title, summary: r.summary ?? "",
    sourceName: r.source_name, sourceUrl: r.url, sourceId: r.source_id, firstParty: r.first_party, official,
    role: roleOf(r.source_kind, official), score: null, publishedAt: r.wire_at.toISOString(), sources: 1,
  };
};

/** "10 月 4 日 08:00": one end of a quiet issue's window, as its lead paragraph names it. */
function windowPoint(at: Date): string {
  const day = beijingDate(at);
  return `${Number(day.slice(5, 7))} 月 ${Number(day.slice(8, 10))} 日 ${beijingTime(at)}`;
}

/** The save of compose.ts, for the wire: same table, same revision rule, same change notice. */
async function saveWireReport(key: string, start: Date, end: Date, content: Record<string, unknown>, reason: string | undefined): Promise<boolean> {
  return sql.begin(async (tx) => {
    const insert = async () => {
      await tx`SELECT pg_advisory_xact_lock(hashtext('report_issue_number:daily'))`;
      const [next] = await tx<{ n: number }[]>`
        SELECT (greatest(coalesce(max(issue_number), 0), count(*)::int) + 1)::int AS n FROM reports WHERE kind = 'daily'`;
      return (await tx`INSERT INTO reports (kind, key, issue_number, window_start, window_end, content, generated_at)
        VALUES ('daily', ${key}, ${next!.n}, ${start}, ${end}, ${tx.json(content as never)}, now()) ON CONFLICT (kind, key) DO NOTHING`).count > 0;
    };
    let written: boolean;
    if (reason === undefined) written = await insert();
    else {
      const [existing] = await tx<{ id: number; revision: number; content: unknown; generated_at: Date }[]>`
        SELECT id, revision, content, generated_at FROM reports WHERE kind = 'daily' AND key = ${key} FOR UPDATE`;
      if (existing) {
        await tx`INSERT INTO report_revisions (report_id, revision, content, generated_at, reason)
                 VALUES (${existing.id}, ${existing.revision}, ${tx.json(existing.content as never)}, ${existing.generated_at}, ${reason}) ON CONFLICT DO NOTHING`;
        await tx`UPDATE reports SET content = ${tx.json(content as never)}, window_start = ${start}, window_end = ${end}, generated_at = now(),
                   revision = revision + 1, updated_at = now() WHERE id = ${existing.id}`;
        written = true;
      } else written = await insert();
    }
    if (written) await emit("reportsChanged", { reason: `daily ${key} published` }, tx);
    return written;
  });
}

/**
 * The wire daily for `date`: the previous Beijing day's wire, grouped by section. Without a reason
 * an existing issue stays; with one it is replaced as a revision. A window whose items are still
 * being processed is an upstream delay, not a quiet day: the run fails and is caught up later.
 */
export async function composeWireDaily(date: string, reason?: string): Promise<{ key: string; entries: number }> {
  const [previous] = await sql<{ entries: number }[]>`
    SELECT coalesce((content->'metrics'->>'totalEvents')::int, 0) AS entries FROM reports WHERE kind = 'daily' AND key = ${date}`;
  if (previous && reason === undefined) return { key: date, entries: previous.entries };
  const start = beijingAt(addDays(date, -1), "00:00");
  const end = beijingAt(date, "00:00");
  // The window runs on the wire's own clock — the source's published time, falling back to the
  // timeline time — and through the wire's display gates: an issue assembled from everything
  // merely eligible would carry the model line's off-topic stock (a US pop tour led the
  // 2026-12-03 issue) that the wire itself already hides.
  const rows = await sql<WireRow[]>`
    SELECT ${PUBLIC_ITEM_COLUMNS}, p.tags, (s.tier = 'T1') AS first_party,
      coalesce(p.published_at, p.timeline_at) AS wire_at,
      s.id AS source_id, s.kind AS source_kind, s.tier AS source_tier
    FROM publications p JOIN sources s ON s.id = p.source_id
    WHERE p.visibility = 'public' AND p.eligible AND NOT p.backfill
      AND coalesce(p.published_at, p.timeline_at) >= ${start} AND coalesce(p.published_at, p.timeline_at) < ${end}
      ${wireDisplayGate()}
    ORDER BY wire_at DESC, p.article_id`;
  if (rows.length === 0) {
    const [{ pending }] = await sql<{ pending: number }[]>`
      SELECT count(*)::int AS pending FROM articles a JOIN sources s ON s.id = a.source_id
      WHERE s.enabled AND a.processing_state IN ('new', 'analyzed')
        AND coalesce(a.published_at, a.discovered_at) >= ${start} AND coalesce(a.published_at, a.discovered_at) < ${end}`;
    if (pending > 0) throw new Error(`wire daily ${date}: ${pending} items of its window are still being processed`);
  }
  const entries = rows.map(toEntry);
  const bySection = new Map<string, DailyEntry[]>();
  rows.forEach((r, i) => {
    const key = sectionKeyOf(r.category);
    bySection.set(key, [...(bySection.get(key) ?? []), entries[i]!]);
  });
  const sections = SECTIONS
    .map((s) => ({ key: s.key, label: s.label, items: (bySection.get(s.key) ?? []).slice(0, PER_SECTION) }))
    .filter((s) => s.items.length > 0);
  const mainIds = new Set(sections.flatMap((s) => s.items.map((i) => i.itemId)));
  const main = entries.filter((e) => mainIds.has(e.itemId));
  const flashes = entries.filter((e) => !mainIds.has(e.itemId)).slice(0, FLASH_MAX);
  // The lead: the newest first-hand entry, else the newest entry of the day.
  const lead = main.find((e) => e.firstParty) ?? main[0];
  const highlights = main.filter((e) => e !== lead).slice(0, HIGHLIGHTS).map((e) => e.itemId);
  const mainRows = rows.filter((r) => mainIds.has(r.id));
  const content = {
    date,
    lead: lead
      ? { title: lead.title, leadParagraph: lead.summary }
      : { title: REPORTS.quiet.title, leadParagraph: REPORTS.quiet.paragraph.replace("{start}", windowPoint(start)).replace("{end}", windowPoint(end)) },
    leadItemId: lead?.itemId ?? null,
    highlights,
    sections,
    flashes,
    metrics: {
      totalEvents: main.length,
      sourcesCount: new Set(main.map((e) => e.sourceId)).size,
      modelsReleased: mainRows.filter((r) => isRelease(r.category, r.tags) && r.first_party).length,
      firstPartyEvents: main.filter((e) => e.firstParty).length,
    },
    windowStart: start.toISOString(),
    windowEnd: end.toISOString(),
    generator: { version: WIRE_REPORT_VERSION, wireItems: rows.length, carried: main.length, flashes: flashes.length },
  };
  await saveWireReport(date, start, end, content, reason);
  return { key: date, entries: main.length };
}
