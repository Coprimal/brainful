import type { ComponentType } from "preact";
import { useEffect, useState } from "preact/hooks";
import { LocationProvider, Route, Router, useLocation } from "preact-iso";
import { PlayerBar } from "./account/PlayerBar";
import { SignIn } from "./account/SignIn";
import { BadgeParty } from "./badges/BadgeParty";
import { useT } from "./i18n";
import { Welcome } from "./onboard/Welcome";
import "./pages/pages.css";
import { Home } from "./pages/Home";
import { LevelSkeleton } from "./pages/LevelSkeleton";
import { Button } from "./ui/Button";
import { GuestBanner } from "./ui/GuestBanner";
import { LanguageMenu } from "./ui/LanguageMenu";
import { SiteFooter } from "./ui/SiteFooter";
import { isBoardPage, SiteNav } from "./ui/SiteNav";
import { Toaster } from "./ui/Toast";
import { Wordmark } from "./ui/Wordmark";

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

const LevelsPage = lazyPage(
  () => import("./pages/Levels").then((m) => m.Levels),
  PageWait,
);

const ProfilePage = lazyPage(
  () => import("./pages/Profile").then((m) => m.Profile),
  PageWait,
);

const DailyPage = lazyPage(
  () => import("./pages/Daily").then((m) => m.Daily),
  PageWait,
);

const ArchivePage = lazyPage(
  () => import("./pages/Archive").then((m) => m.Archive),
  PageWait,
);

const BoardsPage = lazyPage(
  () => import("./pages/Leaderboards").then((m) => m.Leaderboards),
  PageWait,
);

const ShopPage = lazyPage(
  () => import("./pages/Shop").then((m) => m.Shop),
  PageWait,
);

const CreatePage = lazyPage(
  () => import("./pages/Create").then((m) => m.Create),
  PageWait,
);

const EditPage = lazyPage(
  () => import("./pages/Edit").then((m) => m.Edit),
  () => (isBoardPage(useLocation()) ? <LevelSkeleton /> : <PageWait />),
);

const PlayerPage = lazyPage(
  () => import("./pages/Player").then((m) => m.Player),
  PageWait,
);

const AboutPage = lazyPage(
  () => import("./pages/About").then((m) => m.About),
  PageWait,
);

const PrivacyPage = lazyPage(
  () => import("./pages/Privacy").then((m) => m.Privacy),
  PageWait,
);

const PlayPage = lazyPage(
  () => import("./pages/Level").then((m) => m.Level),
  LevelSkeleton,
);

function TopBar() {
  return (
    <header class="topbar">
      <div class="topbar__in">
        <a class="brand" href="/">
          <img
            class="brand__logo"
            src="/logo.png"
            alt=""
            width="32"
            height="32"
          />
          <span class="brand__name">
            <Wordmark />
          </span>
        </a>
        <SiteNav />
        <LanguageMenu />
        <PlayerBar />
      </div>
    </header>
  );
}

/** What greets a guest, away from the boards: nothing pops up or moves there. */
function GuestNotes() {
  const location = useLocation();
  if (isBoardPage(location)) return null;
  const { path } = location;
  return (
    <>
      {path !== "/profile" && <GuestBanner />}
      {path === "/" && <Welcome />}
    </>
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
      <GuestNotes />
      <main class="page">
        <Router>
          <Route path="/" component={Home} />
          <Route path="/styleguide" component={Styleguide} />
          <Route path="/admin" component={Admin} />
          <Route path="/type/:type" component={LevelsPage} />
          <Route path="/profile" component={ProfilePage} />
          <Route path="/daily" component={DailyPage} />
          <Route path="/archive" component={ArchivePage} />
          <Route path="/leaderboards" component={BoardsPage} />
          <Route path="/shop" component={ShopPage} />
          <Route path="/create" component={CreatePage} />
          <Route path="/create/:id" component={EditPage} />
          <Route path="/play/:id" component={PlayPage} />
          <Route path="/player/:id" component={PlayerPage} />
          <Route path="/about" component={AboutPage} />
          <Route path="/privacy" component={PrivacyPage} />
          <Route default component={NotFound} />
        </Router>
      </main>
      <SiteFooter />
      <SignIn />
      <BadgeParty />
      <Toaster />
    </LocationProvider>
  );
}
