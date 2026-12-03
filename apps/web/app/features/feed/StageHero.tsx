import { STAGE_HERO } from "@aihot/site";

/**
 * Skin C · 舞台金属风: the big-event hero at the top of the wire, behind the STAGE_HERO flag in
 * site/site.ts (default off — switch it on for a comeback day or an award night). A black block:
 * the group's Latin name in chrome display type (the only chrome on the site), the Chinese
 * headline in plain white bold, meta in flat silver-grey, and the event's one group colour as
 * the single point accent (the dot, the rule). Styles live in app.css (.skin-stage).
 */
export function StageHero() {
  if (!STAGE_HERO.enabled) return null;
  const accent = STAGE_HERO.accent;
  return (
    <section aria-label={STAGE_HERO.headline} className="skin-stage mb-5 overflow-hidden rounded-sheet px-5 py-6 lg:px-8 lg:py-9" style={{ ["--stage-accent" as string]: accent }}>
      <p className="flex items-center gap-2 text-ui-caption font-semibold uppercase tracking-[0.22em] text-[#9aa0ae]">
        <span aria-hidden="true" className="inline-block size-2 shrink-0 rounded-full" style={{ background: accent, boxShadow: `0 0 10px ${accent}` }} />
        {STAGE_HERO.kicker}
      </p>
      <p className="chrome-display mt-3 select-none text-ui-display-8 font-black uppercase leading-[0.95] tracking-[-0.01em] lg:text-ui-display-10">
        {STAGE_HERO.groupName}
      </p>
      <h2 className="mt-4 text-ui-title-3 font-extrabold leading-[1.3] text-white lg:text-ui-display-2">{STAGE_HERO.headline}</h2>
      <p className="mt-2 max-w-[34em] text-ui-body leading-[1.7] text-[#9aa0ae]">{STAGE_HERO.note}</p>
      <div aria-hidden="true" className="mt-6 h-px w-full bg-white/10">
        <div className="h-px w-24" style={{ background: accent }} />
      </div>
    </section>
  );
}
