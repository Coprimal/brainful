import { useLocation } from "preact-iso";
import { useT } from "../i18n";
import { Icon } from "../ui/Icon";
import "./strings";

type Props = {
  /** The next level's ID in play order. */
  next: string;
  /** The list of this type's levels: where Back leads from the next level. */
  typeHref?: string;
};

/** The page before this one, where the browser tells it. */
function pageBefore(): string | undefined {
  const nav = window.navigation;
  const url = nav?.entries()[(nav.currentEntry?.index ?? 0) - 1]?.url;
  return url ? new URL(url).pathname : undefined;
}

/** To the next level, which takes this one's place in the history: Back skips it, to the list. */
export function NextLevel({ next, typeHref }: Props) {
  const t = useT();
  const { route } = useLocation();
  const href = `/play/${next}`;
  const go = (e: MouseEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    if (!typeHref) return;
    if (pageBefore() !== typeHref) {
      // The list stands here instead; the router then follows the link.
      history.replaceState(null, "", typeHref);
      return;
    }
    // The list is there already, with its filter and page.
    e.preventDefault();
    e.stopPropagation(); // the router would add a page
    route(href, true);
    scrollTo(0, 0); // the router does it only for an added page
  };
  return (
    <a class="btn btn--primary btn--md" href={href} onClick={go}>
      {t("level.nextLevel")}
      <Icon name="next" size={16} />
    </a>
  );
}
