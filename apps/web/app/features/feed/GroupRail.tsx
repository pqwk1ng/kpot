import { GROUP_RAIL } from "@aihot/site";
import { Link } from "../../lib/link";
import { useT } from "../../lib/i18n";
import { useHorizontalScroll } from "../../lib/use-horizontal-scroll";

/**
 * The group rail in the wire's header zone (KPOT restructure, 2026-11-29): fans navigate by group
 * first, category second, so the entities sit as a horizontal strip above the category row. Each
 * chip is the group's tag filter. The chosen chip is filled with ink, like the pill filters.
 */
export function GroupRail({ activeTag }: { activeTag: string | null }) {
  const t = useT();
  const rail = useHorizontalScroll<HTMLDivElement>();
  const chip = (on: boolean) =>
    `inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-ui-label font-medium transition-colors ${
      on ? "border-ink bg-ink text-bg" : "border-line bg-surface text-ink-2 hover:border-line-strong hover:text-ink"
    }`;
  return (
    <div className="mb-4 flex items-center gap-2.5">
      <span className="hidden shrink-0 text-ui-caption font-semibold tracking-[0.18em] text-ink-4 lg:block">{t("按组合", "Groups")}</span>
      <div ref={rail} className="scrollbar-none -mx-1 flex min-w-0 flex-1 cursor-grab items-center gap-1.5 overflow-x-auto px-1 py-0.5 active:cursor-grabbing" role="navigation" aria-label={t("按组合筛选", "Filter by group")}>
        <Link to="/all" aria-current={!activeTag ? "page" : undefined} className={chip(!activeTag)}>
          {t("全部", "All")}
        </Link>
        {GROUP_RAIL.map((name) => {
          const on = activeTag === name;
          return (
            <Link key={name} to={`/all?tag=${encodeURIComponent(name)}`} aria-current={on ? "page" : undefined} className={chip(on)}>
              {name}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
