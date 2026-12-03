import { useEffect } from "react";
import { useHydrated } from "../../lib/hydration";
import { getReadIds, setChangelogSeen, useChangelogSeen } from "../../lib/local-state";

/**
 * True while the changelog has an entry newer than the one this reader last opened. A first visit (nothing read in
 * this browser yet) counts from now: everything is new to a first-time reader, so the dot would only say "unread"
 * about the site itself; it lights for the updates that come after. A returning reader who never opened the
 * changelog still sees it.
 *
 * The sidebar this hook was named for is gone (KPOT restructure, 2026-11-29: the masthead in
 * Masthead.tsx is the site's frame now); the hook stays here because the tab bar, the 更多 page and
 * the masthead all read it from this module.
 */
export function useChangelogDot(latestVersion: string | null): boolean {
  const seen = useChangelogSeen();
  const mounted = useHydrated();
  useEffect(() => {
    if (mounted && latestVersion && !seen && getReadIds().length === 0) setChangelogSeen(latestVersion);
  }, [mounted, latestVersion, seen]);
  if (!mounted || !latestVersion) return false;
  return seen ? seen < latestVersion : getReadIds().length > 0;
}
