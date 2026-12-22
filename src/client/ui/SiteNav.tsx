import { useLocation } from "preact-iso";
import { addMessages, useT } from "../i18n";
import { Icon } from "./Icon";

addMessages({
  en: {
    "nav.main": "Main",
    "nav.daily": "Daily",
    "nav.boards": "Leaderboards",
    "nav.shop": "Shop",
  },
  vi: {
    "nav.main": "Chính",
    "nav.daily": "Hằng ngày",
    "nav.boards": "Xếp hạng",
    "nav.shop": "Cửa hàng",
  },
});

const LINKS = [
  ["/", "nav.home", "home"],
  ["/daily", "nav.daily", "calendar"],
  ["/leaderboards", "nav.boards", "trophy"],
  ["/shop", "nav.shop", "bag"],
] as const;

/** Icons in the top bar, named on hover; on a phone, tabs at the bottom (a level has its tools there). */
export function SiteNav() {
  const t = useT();
  const { path } = useLocation();
  const page = path === "/archive" ? "/daily" : path; // part of it
  return (
    <nav
      class="nav"
      aria-label={t("nav.main")}
      data-level={path.startsWith("/play/") || undefined}
    >
      {LINKS.map(([href, label, icon]) => (
        <a
          key={href}
          class="nav__link"
          href={href}
          aria-current={page === href ? "page" : undefined}
        >
          <Icon name={icon} size={20} />
          <span class="nav__label">{t(label)}</span>
        </a>
      ))}
    </nav>
  );
}
