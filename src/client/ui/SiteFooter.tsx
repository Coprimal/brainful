import { useLocation } from "preact-iso";
import { version } from "../../../package.json";
import { addMessages, useT } from "../i18n";
import { isBoardPage } from "./SiteNav";

addMessages({
  en: {
    "footer.by": "Made by",
    "footer.about": "About",
    "footer.privacy": "Privacy",
    "footer.terms": "Terms",
  },
  vi: {
    "footer.by": "Sản phẩm của",
    "footer.about": "Giới thiệu",
    "footer.privacy": "Quyền riêng tư",
    "footer.terms": "Điều khoản",
  },
});

/** Always in view at the bottom; on a phone, where the tabs are, at the page's end. */
export function SiteFooter() {
  const t = useT();
  const board = isBoardPage(useLocation());
  return (
    <footer class="site-footer" data-level={board || undefined}>
      <div class="site-footer__in">
        <span>
          {t("footer.by")}{" "}
          <a href="https://coprimal.dev" target="_blank" rel="noopener">
            Coprimal
          </a>{" "}
          © {new Date().getFullYear()}
        </span>
        <span class="site-footer__links">
          <a href="/about">{t("footer.about")}</a>
          <span aria-hidden="true">·</span>
          <a href="/privacy">{t("footer.privacy")}</a>
          <span aria-hidden="true">·</span>
          <a href="/terms">{t("footer.terms")}</a>
          <span aria-hidden="true">·</span>
          <span class="site-footer__version">Brainful v{version}</span>
        </span>
      </div>
    </footer>
  );
}
