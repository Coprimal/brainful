import type { ComponentChildren } from "preact";
import { addMessages, useT } from "../i18n";
import { Icon } from "./Icon";

addMessages({
  en: {
    "pager.pages": "Pages",
    "pager.page": "Page {n} of {total}",
    "pager.prev": "Previous",
    "pager.next": "Next",
  },
  vi: {
    "pager.pages": "Trang",
    "pager.page": "Trang {n} trên {total}",
    "pager.prev": "Trước",
    "pager.next": "Sau",
  },
});

/** The page the URL asks for, from 1; anything else is the first. */
export const pageOf = (query: string | undefined): number =>
  Math.max(1, Math.trunc(Number(query)) || 1);

/** Previous and next, as links; nothing for a single page. */
export function Pager({
  page,
  pages,
  href,
}: {
  page: number;
  pages: number;
  href(page: number): string;
}) {
  const t = useT();
  if (pages <= 1) return null;
  return (
    <nav class="pager" aria-label={t("pager.pages")}>
      <PageLink to={page > 1 ? href(page - 1) : undefined}>
        <Icon name="back" size={16} />
        {t("pager.prev")}
      </PageLink>
      <span class="pager__at">
        {t("pager.page", { n: String(page), total: String(pages) })}
      </span>
      <PageLink to={page < pages ? href(page + 1) : undefined}>
        {t("pager.next")}
        <Icon name="next" size={16} />
      </PageLink>
    </nav>
  );
}

/** A link styled as a button; without `to` it is a disabled one. */
function PageLink({
  to,
  children,
}: {
  to: string | undefined;
  children: ComponentChildren;
}) {
  const cls = "btn btn--secondary btn--sm";
  return to ? (
    <a class={cls} href={to}>
      {children}
    </a>
  ) : (
    <button type="button" class={cls} disabled>
      {children}
    </button>
  );
}
