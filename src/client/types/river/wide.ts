import { useEffect, useState } from "preact/hooks";

const WIDE = "(min-width: 721px)";

/** Whether the screen has the width for a boat that crosses sideways. */
export function useWide(): boolean {
  const [wide, setWide] = useState(() => matchMedia(WIDE).matches);
  useEffect(() => {
    const query = matchMedia(WIDE);
    const update = () => setWide(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return wide;
}
