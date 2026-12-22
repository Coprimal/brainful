import { useLocation } from "preact-iso";
import { version } from "../../../package.json";
import { addMessages, useT } from "../i18n";

addMessages({
  en: { "footer.by": "Made by" },
  vi: { "footer.by": "Sản phẩm của" },
});

/** Always in view at the bottom; on a phone, where the tabs are, at the page's end. */
export function SiteFooter() {
  const t = useT();
  const { path } = useLocation();
  return (
    <footer
      class="site-footer"
      data-level={path.startsWith("/play/") || undefined}
    >
      <div class="site-footer__in">
        <span>
          {t("footer.by")}{" "}
          <a href="https://coprimal.dev" target="_blank" rel="noopener">
            Coprimal
          </a>
        </span>
        <span>© {new Date().getFullYear()}</span>
        <span class="site-footer__version">Brainful v{version}</span>
      </div>
    </footer>
  );
}
