import { useLayoutEffect } from "preact/hooks";

const SITE = "Brainful";

/** Names the page in the browser's tab; a page without one shows only the site's name. */
export function TabTitle({ text }: { text: string }) {
  useLayoutEffect(() => {
    document.title = `${text} · ${SITE}`;
    return () => {
      document.title = SITE;
    };
  }, [text]);
  return null;
}
