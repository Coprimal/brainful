import { useLayoutEffect } from "preact/hooks";
import { plain } from "../i18n";

const SITE = "Brainful";

/** Names the page in the browser's tab; a page without one shows only the site's name. */
export function TabTitle({ text }: { text: string }) {
  useLayoutEffect(() => {
    document.title = `${plain(text)} · ${SITE}`;
    return () => {
      document.title = SITE;
    };
  }, [text]);
  return null;
}
