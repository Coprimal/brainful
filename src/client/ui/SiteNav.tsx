import { useLocation } from "preact-iso";
import { addMessages, useT } from "../i18n";
import { Icon } from "./Icon";

addMessages({
  en: {
    "nav.main": "Main",
    "nav.daily": "Daily",
    "nav.iq": "IQ",
    "nav.boards": "Leaderboards",
    "nav.shop": "Shop",
    "nav.create": "Create",
  },
  vi: {
    "nav.main": "Chính",
    "nav.daily": "Hằng ngày",
    "nav.iq": "IQ",
    "nav.boards": "Xếp hạng",
    "nav.shop": "Cửa hàng",
    "nav.create": "Sáng tạo",
  },
});

const LINKS = [
  ["/", "nav.home", "home"],
  ["/daily", "nav.daily", "calendar"],
  ["/iq", "nav.iq", "brain"],
  ["/leaderboards", "nav.boards", "trophy"],
  ["/shop", "nav.shop", "bag"],
  ["/create", "nav.create", "pencil"],
] as const;

/** Whether this address is a board to play: a level, a door, or a test play. */
export const isBoardPage = ({
  path,
  query,
}: {
  path: string;
  query: Record<string, string>;
}): boolean =>
  path.startsWith("/play/") ||
  path.startsWith("/doors/") ||
  (path.startsWith("/create/") && query.play === "1");

/** The tab that a page is part of. */
const tabOf = (path: string) => {
  if (path === "/archive") return "/daily";
  return path.startsWith("/create/") ? "/create" : path;
};

/** Icons in the top bar, named on hover (by touch, always); on a phone, tabs at the bottom (a level has its tools there). */
export function SiteNav() {
  const t = useT();
  const location = useLocation();
  const tab = tabOf(location.path);
  return (
    <nav
      class="nav"
      aria-label={t("nav.main")}
      data-level={isBoardPage(location) || undefined}
    >
      {LINKS.map(([href, label, icon]) => (
        <a
          key={href}
          class="nav__link"
          href={href}
          aria-current={tab === href ? "page" : undefined}
        >
          <Icon name={icon} size={20} />
          <span class="nav__label">{t(label)}</span>
        </a>
      ))}
    </nav>
  );
}
