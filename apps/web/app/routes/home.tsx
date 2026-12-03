import { redirect } from "react-router";
import type { Route } from "./+types/home";
import { pagePathname } from "../lib/api.server";
import type { Screen } from "../components/shell/screens";
import { L, localeOf, localizePath } from "../lib/i18n";

export const handle: Screen = { tab: "featured", name: L("刚下锅", "Fresh Out of the Pot") };
export { pageHeaders as headers } from "../lib/api.server";

/**
 * The home page is the wire: KPOT has no separate 精选 feed, so / sends every visit — parameters
 * included, so filtered and search links keep working — to /all, the direct feed newest first.
 */
export async function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const locale = localeOf(pagePathname(request));
  throw redirect(localizePath(`/all${url.search}`, locale));
}

export default function Home() {
  return null;
}
