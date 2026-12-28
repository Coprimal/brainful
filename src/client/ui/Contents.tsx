import { useLayoutEffect, useRef, useState } from "preact/hooks";
import "../home/home.css"; // .aside

/** Under the top bar, with some room: a part whose top is above this is read. */
const READ_LINE = 120;

/**
 * The part being read: the last one whose top went by. Those that are still
 * below when the page ends never will: there it is the one that the address
 * names, or the page's last.
 */
function useReading(ids: string[]): string {
  const [reading, setReading] = useState(ids[0]);
  /** The reader went on after the address named a part. */
  const moved = useRef(false);
  useLayoutEffect(() => {
    const look = () => {
      const { scrollHeight } = document.documentElement;
      const isEnd = innerHeight + scrollY >= scrollHeight - 2;
      const gone = ids.filter((id) => {
        const top = document.getElementById(id)?.getBoundingClientRect().top;
        return top !== undefined && top < READ_LINE;
      });
      const rest = isEnd ? ids.slice(gone.length) : [];
      const named = location.hash.slice(1);
      // A page that does not scroll has its end in view from the start.
      const last = scrollY > 0 ? rest.at(-1) : undefined;
      setReading(
        rest.includes(named) ? named : (last ?? gone.at(-1) ?? ids[0]),
      );
    };
    // The page comes after its address, so the browser found no part there yet.
    // While more of it loads, that part stays in place until the reader goes on.
    const stay = () => {
      if (!moved.current) {
        document.getElementById(location.hash.slice(1))?.scrollIntoView();
      }
      look();
    };
    stay();
    const off = new AbortController();
    const { signal } = off;
    addEventListener("scroll", look, { signal, passive: true });
    addEventListener("hashchange", look, { signal });
    const move = ({ type }: Event) => {
      moved.current = type !== "hashchange";
    };
    for (const type of ["hashchange", "pointerdown", "keydown", "wheel"]) {
      addEventListener(type, move, { signal, passive: true });
    }
    // What loads, or another tab, makes the page longer or shorter.
    const size = new ResizeObserver(stay);
    size.observe(document.body);
    return () => {
      off.abort();
      size.disconnect();
    };
  }, [ids.join()]);
  return reading;
}

/**
 * Links to the parts of a page (`.has-aside`), each to the element with its id:
 * beside the column, or in rows where there is no room.
 */
export function Contents({
  label,
  parts,
}: {
  label: string;
  parts: readonly { id: string; name: string }[];
}) {
  const reading = useReading(parts.map(({ id }) => id));
  return (
    <aside class="aside aside--left">
      <nav class="toc" aria-label={label}>
        {parts.map(({ id, name }) => (
          <a
            key={id}
            class="toc__link"
            href={`#${id}`}
            aria-current={id === reading ? "location" : undefined}
          >
            {name}
          </a>
        ))}
      </nav>
    </aside>
  );
}
