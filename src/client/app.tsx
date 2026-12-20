import type { ComponentType } from "preact";
import { useEffect, useState } from "preact/hooks";
import { LocationProvider, Route, Router } from "preact-iso";
import { LOCALES, type Locale, setLocale, useLocale, useT } from "./i18n";
import "./pages/pages.css";
import { Home } from "./pages/Home";
import { Button } from "./ui/Button";
import { Toaster } from "./ui/Toast";

const LOCALE_NAMES: Record<Locale, string> = { en: "EN", vi: "VI" };

/** Loads a page chunk; a same-shape placeholder shows at once, its spinner fades in after ~150 ms. */
function lazyPage<P extends object>(
  load: () => Promise<ComponentType<P>>,
  cls: string,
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
        <section class={`page-body ${cls}`}>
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
    return (
      <section class={`page-body ${cls}`} aria-busy="true">
        <span class="wait" role="status" aria-label={t("common.loading")}>
          <span class="spinner" />
        </span>
      </section>
    );
  };
}

const Styleguide = lazyPage(
  () => import("./pages/Styleguide").then((m) => m.Styleguide),
  "styleguide-wait",
);

const PlayPage = lazyPage(
  () => import("./pages/Level").then((m) => m.Level),
  "styleguide-wait",
);

function LanguageSwitch() {
  const t = useT();
  const locale = useLocale();
  return (
    <nav class="lang" aria-label={t("nav.language")}>
      {LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          class="lang__btn"
          aria-pressed={l === locale}
          onClick={() => setLocale(l)}
        >
          {LOCALE_NAMES[l]}
        </button>
      ))}
    </nav>
  );
}

function TopBar() {
  const t = useT();
  return (
    <header class="topbar">
      <a class="brand" href="/">
        <img
          class="brand__logo"
          src="/logo.png"
          alt=""
          width="32"
          height="32"
        />
        <span class="brand__name">{t("app.name")}</span>
      </a>
      <LanguageSwitch />
    </header>
  );
}

function NotFound() {
  const t = useT();
  return (
    <section class="page-body">
      <h1 class="page-title">{t("common.notFound")}</h1>
      <a class="back" href="/">
        {t("nav.home")}
      </a>
    </section>
  );
}

export function App() {
  return (
    <LocationProvider>
      <TopBar />
      <main class="page">
        <Router>
          <Route path="/" component={Home} />
          <Route path="/styleguide" component={Styleguide} />
          <Route path="/play/:id" component={PlayPage} />
          <Route default component={NotFound} />
        </Router>
      </main>
      <Toaster />
    </LocationProvider>
  );
}
