import type { ComponentType } from "preact";
import { useEffect, useState } from "preact/hooks";
import { useT } from "./i18n";
import { Button } from "./ui/Button";

/** Loads the chunk of a page or a dialog; a same-shape placeholder shows at once, its spinner fades in after ~150 ms. */
export function lazyPage<P extends object>(
  load: () => Promise<ComponentType<P>>,
  Placeholder: ComponentType,
) {
  return (props: P) => {
    const t = useT();
    const [Page, setPage] = useState<ComponentType<P> | null>(null);
    const [failed, setFailed] = useState(false);
    const [tries, setTries] = useState(0);
    useEffect(() => {
      load().then(
        (p) => setPage(() => p),
        () => setFailed(true),
      );
    }, [tries]);
    if (Page) return <Page {...props} />;
    if (failed) {
      return (
        <section class="page-body">
          <p role="alert">{t("common.notFound")}</p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setFailed(false);
              setTries(tries + 1);
            }}
          >
            {t("common.reset")}
          </Button>
        </section>
      );
    }
    return <Placeholder />;
  };
}
