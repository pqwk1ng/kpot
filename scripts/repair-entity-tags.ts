// Repair poisoned entity tags (KPOT, 2026-12-03): the retired model line attached entity tags
// the item's own text does not support — a Matt Rife comedy-boxscore item carried entity:bts,
// an Armenta signing entity:illit — and every relevance gate treats an entity:% tag as proof,
// so those items passed the Billboard K-pop gate and led a daily. This script re-verifies each
// publication's entity tags against its own title/original title/summary with the same lexicon
// the direct path uses (wire-quality entitiesOf), and strips the ones the text cannot support,
// together with the matching plain name tag. Dry-run by default; --apply writes.
//   docker exec aihot-worker-1 node scripts/repair-entity-tags.ts [--apply]
import { IDENTITY_LEXICON } from "@aihot/industry/taxonomy";
import { closeDb, sql } from "@aihot/backend/db";
import { entitiesOf, glossaryNamesOf } from "@aihot/backend/editorial/wire-quality";

const apply = process.argv.includes("--apply");
const NAME_OF = new Map(IDENTITY_LEXICON.map((e) => [e.id, e.name]));
// The lexicon covers 25 ids; the pool also carries entity tags for glossary-only groups
// (bigbang, itzy, nmixx, red-velvet, tws). Those verify against the glossary instead: the
// group's standard name or a variant must actually appear in the item's own text.
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
function supported(id: string, text: string, lexiconHits: Set<string>, glossaryHits: Set<string>): boolean {
  if (lexiconHits.has(id)) return true;
  for (const standard of glossaryHits) if (norm(standard) === norm(id)) return true;
  return false;
}

interface Row { article_id: string; source_id: string; title: string; original_title: string | null; summary: string | null; tags: string[] }

try {
  const rows = await sql<Row[]>`SELECT article_id, source_id, title, original_title, summary, tags FROM publications`;
  let changed = 0;
  let strippedTags = 0;
  const examples: string[] = [];
  for (const r of rows) {
    const entityTags = (r.tags ?? []).filter((t) => t.startsWith("entity:"));
    if (!entityTags.length) continue;
    const text = `${r.title}\n${r.original_title ?? ""}\n${r.summary ?? ""}`;
    const lexiconHits = entitiesOf(text);
    const glossaryHits = glossaryNamesOf(text);
    const bad = entityTags.filter((t) => !supported(t.slice("entity:".length), text, lexiconHits, glossaryHits));
    if (!bad.length) continue;
    const badNames = new Set<string>();
    for (const t of bad) {
      const id = t.slice("entity:".length);
      const n = NAME_OF.get(id);
      if (n) badNames.add(n);
      for (const standard of glossaryHits) if (norm(standard) === norm(id)) badNames.add(standard);
      // A glossary standard can be the plain tag even when the item's text never named it —
      // that is exactly the poisoned case — so match against all standards by id form.
      for (const tag of r.tags ?? []) if (!tag.startsWith("entity:") && norm(tag) === norm(id)) badNames.add(tag);
    }
    const next = (r.tags ?? []).filter((t) => !bad.includes(t) && !badNames.has(t));
    changed += 1;
    strippedTags += bad.length;
    if (examples.length < 12) examples.push(`[${r.source_id}] ${r.title.slice(0, 60)} — strip ${bad.join(", ")}`);
    if (apply) await sql`UPDATE publications SET tags = ${next} WHERE article_id = ${r.article_id}`;
  }
  console.log(`${apply ? "APPLIED" : "DRY-RUN"}: ${rows.length} publications, ${changed} changed, ${strippedTags} entity tags stripped`);
  for (const e of examples) console.log("  " + e);
} finally {
  await closeDb();
}
