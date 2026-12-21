import type { ComponentType } from "preact";
import { useEffect, useState } from "preact/hooks";
import { LocationProvider, Route, Router } from "preact-iso";
import { useAdmin } from "./admin.ts";
import { useT } from "./i18n";
import "./pages/pages.css";
import { Home } from "./pages/Home";
import { LevelSkeleton } from "./pages/LevelSkeleton";
import { Button } from "./ui/Button";
import { LanguageMenu } from "./ui/LanguageMenu";
import { Toaster } from "./ui/Toast";

/** Loads a page chunk; a same-shape placeholder shows at once, its spinner fades in after ~150 ms. */
function lazyPage<P extends object>(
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

function PageWait() {
  const t = useT();
  return (
    <section class="page-body page-wait" aria-busy="true">
      <span class="wait" role="status" aria-label={t("common.loading")}>
        <span class="spinner" />
      </span>
    </section>
  );
}

const Styleguide = lazyPage(
  () => import("./pages/Styleguide").then((m) => m.Styleguide),
  PageWait,
);

const Admin = lazyPage(
  () => import("./pages/Admin").then((m) => m.Admin),
  PageWait,
);

const PlayPage = lazyPage(
  () => import("./pages/Level").then((m) => m.Level),
  LevelSkeleton,
);

function TopBar() {
  const t = useT();
  const admin = useAdmin();
  return (
    <header class="topbar">
      <div class="topbar__in">
        <a class="brand" href="/">
          <img
            class="brand__logo"
            src="/logo.png"
            alt=""
            width="24"
            height="24"
          />
          <span class="brand__name">{t("app.name")}</span>
        </a>
        {admin && (
          <a class="chip topbar__admin" href="/admin">
            Admin
          </a>
        )}
        <LanguageMenu />
      </div>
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
          <Route path="/admin" component={Admin} />
          <Route path="/play/:id" component={PlayPage} />
          <Route default component={NotFound} />
        </Router>
      </main>
      <Toaster />
    </LocationProvider>
  );
}
