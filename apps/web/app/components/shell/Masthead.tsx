import { useLocation } from "react-router";
import { SITE } from "@aihot/site";
import { Wordmark } from "@aihot/site/brand/Logo.tsx";
import { beijingDate } from "@aihot/contracts/time";
import { IntentLink } from "../ui/IntentLink";
import { IconSearch } from "../icons";
import { activeSidebarItem, sidebar } from "./nav";
import { useChangelogDot } from "./Sidebar";
import { ThemeSwitch } from "./ThemeSwitch";
import { openSearch } from "../../features/search/SearchOverlay";
import { monthDay, weekdayLong } from "../../lib/format";
import { Link } from "../../lib/link";
import { pagePath, useLocale, useT } from "../../lib/i18n";

/**
 * The site's frame since the KPOT restructure (2026-11-29): a top masthead instead of AIHOT's left
 * sidebar. Row one is the brand bar — mark + wordmark, today's date (Beijing), search and the
 * appearance switch. Row two (desktop) is the sections as a horizontal nav, the chosen one underlined
 * in ink. On phones the masthead is the brand bar alone: the tab bar below navigates, and each page
 * keeps its own toolbar under it. Not sticky: the pages' own sticky bars keep their offsets.
 */
export function Masthead({ changelogVersion }: { changelogVersion: string | null }) {
  const dot = useChangelogDot(changelogVersion);
  const pathname = pagePath(useLocation().pathname);
  const locale = useLocale();
  const t = useT();
  const items = sidebar(locale).flatMap((s) => s.items);
  const lit = activeSidebarItem(items, pathname);
  const today = beijingDate(Date.now());
  return (
    <header className="border-b border-line bg-bg">
      <div className="mx-auto w-full max-w-[640px] pl-[var(--gutter-l)] pr-[var(--gutter-r)] lg:max-w-[var(--page-max-wide)] lg:px-5 wide:px-7">
        <div className="flex h-12 items-center gap-3 lg:h-16 lg:gap-4">
          <Link to="/" aria-label={t(`${SITE.name} 首页`, `${SITE.name} home`)} className="flex shrink-0 items-center text-ink">
            <Wordmark size={23} />
          </Link>
          <span className="hidden whitespace-nowrap text-ui-label text-ink-4 md:block">
            {monthDay(today, Date.now(), locale)} · {weekdayLong(today, locale)}
          </span>
          <span className="ml-auto flex shrink-0 items-center gap-1.5 lg:gap-3">
            <button
              type="button"
              aria-label={t("搜索", "Search")}
              onClick={(event) => openSearch("", event.currentTarget)}
              className="flex size-10 items-center justify-center rounded-full text-ink-2 transition-colors hover:bg-bg-sunk hover:text-ink"
            >
              <IconSearch size={19} />
            </button>
            <span className="hidden lg:block">
              <ThemeSwitch />
            </span>
          </span>
        </div>
        <nav aria-label={t("主导航", "Main")} className="hidden lg:block">
          <ul className="scrollbar-none -mb-px flex items-center gap-1 overflow-x-auto">
            {items.map((item) => {
              const on = item.to === lit?.to;
              return (
                <li key={item.to} className="shrink-0">
                  <IntentLink
                    to={item.to}
                    aria-current={on ? "page" : undefined}
                    className={`relative flex h-10 items-center gap-1.5 px-3 text-ui-body-sm transition-colors ${on ? "font-semibold text-ink" : "font-medium text-ink-3 hover:text-ink"}`}
                  >
                    {t(item.label)}
                    {dot && item.changelog && <span className="size-1.5 rounded-full bg-hot" aria-label={t("有新的更新", "New updates")} />}
                    {on && <span aria-hidden="true" className="absolute inset-x-3 bottom-0 h-[2px] rounded-full bg-ink" />}
                  </IntentLink>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </header>
  );
}
