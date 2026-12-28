import { LocationProvider, Route, Router, useLocation } from "preact-iso";
import { PlayerBar } from "./account/PlayerBar";
import { Settings } from "./account/Settings";
import { SignIn } from "./account/SignIn";
import { BadgeParty } from "./badges/BadgeParty";
import { useT } from "./i18n";
import { lazyPage } from "./lazy";
import { Welcome } from "./onboard/Welcome";
import { TabTitle } from "./ui/TabTitle";
import "./pages/pages.css";
import { Home } from "./pages/Home";
import { LevelSkeleton } from "./pages/LevelSkeleton";
import { GuestBanner } from "./ui/GuestBanner";
import { LanguageMenu } from "./ui/LanguageMenu";
import { SiteFooter } from "./ui/SiteFooter";
import { isBoardPage, SiteNav } from "./ui/SiteNav";
import { Toaster } from "./ui/Toast";
import { Wordmark } from "./ui/Wordmark";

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

const TermsPage = lazyPage(
  () => import("./pages/Terms").then((m) => m.Terms),
  PageWait,
);

const IqPage = lazyPage(() => import("./pages/Iq").then((m) => m.Iq), PageWait);

const IqPlayPage = lazyPage(
  () => import("./pages/IqPlay").then((m) => m.IqPlay),
  () => <LevelSkeleton iq />,
);

const DoorsPage = lazyPage(
  () => import("./pages/Doors").then((m) => m.Doors),
  PageWait,
);

const DoorPage = lazyPage(
  () => import("./pages/Door").then((m) => m.Door),
  () => <LevelSkeleton />,
);

const PlayPage = lazyPage(
  () => import("./pages/Level").then((m) => m.Level),
  () => <LevelSkeleton />,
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
      <TabTitle text={t("common.notFound")} />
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
          <Route path="/iq" component={IqPage} />
          <Route path="/doors" component={DoorsPage} />
          <Route path="/doors/:n" component={DoorPage} />
          <Route path="/play/iq" component={IqPlayPage} />
          <Route path="/play/:id" component={PlayPage} />
          <Route path="/player/:id" component={PlayerPage} />
          <Route path="/about" component={AboutPage} />
          <Route path="/privacy" component={PrivacyPage} />
          <Route path="/terms" component={TermsPage} />
          <Route default component={NotFound} />
        </Router>
      </main>
      <SiteFooter />
      <SignIn />
      <Settings />
      <BadgeParty />
      <Toaster />
    </LocationProvider>
  );
}
