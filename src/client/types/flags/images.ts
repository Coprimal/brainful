// The addresses of the flag pictures (package flag-icons, MIT). Only the view
// and the guide import this: the list alone is some 20 KB.

const FILES: Record<string, string> = import.meta.glob(
  "/node_modules/flag-icons/flags/4x3/??.svg",
  { eager: true, import: "default", query: "?url&no-inline" },
);

export const flagUrl = (code: string): string | undefined =>
  FILES[`/node_modules/flag-icons/flags/4x3/${code}.svg`];

/** Held on to, so that the browser keeps them ready. */
const loaded = new Map<string, Promise<HTMLImageElement>>();

function load(code: string): Promise<HTMLImageElement> {
  const known = loaded.get(code);
  if (known) return known;
  const img = new Image();
  const ready = new Promise<HTMLImageElement>((resolve) => {
    img.onload = () => resolve(img);
    // The flag's own <img> asks again when its turn comes.
    img.onerror = () => {
      loaded.delete(code);
      resolve(img);
    };
  });
  img.src = flagUrl(code) ?? "";
  loaded.set(code, ready);
  return ready;
}

/** Loads the flags of one question after the other; returns a stop. */
export function loadAhead(questions: readonly (readonly string[])[]) {
  let on = true;
  (async () => {
    for (const codes of questions) {
      if (!on) return;
      await Promise.all(codes.map(load));
    }
  })();
  return () => {
    on = false;
  };
}
