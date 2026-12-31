import type { ComponentType } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { useLocation } from "preact-iso";
import { isCreationId } from "../../core/creation.ts";
import { GUEST_LEVELS, guestLocked } from "../../core/guest.ts";
import {
  type Level as LevelData,
  type LevelEntry,
  LevelId,
} from "../../core/level.ts";
import type { LevelType } from "../../core/registry.ts";
import { openSignIn } from "../account/SignIn";
import { useAdmin } from "../admin.ts";
import type { CommunityLevel } from "../community/data.ts";
import type { EditCopy } from "../community/EditCopy";
import type { ReportDialog } from "../community/ReportDialog";
import type { communityRun } from "../community/run-community.ts";
import { shouldAutoOpen } from "../help/seen";
import { useT } from "../i18n";
import { levelBody, typeLevels } from "../level/data.ts";
import { FeedbackDialog } from "../level/FeedbackDialog";
import { LevelShell } from "../level/LevelShell";
import { RateRow } from "../level/RateRow";
import { officialRun } from "../level/run-official.ts";
import { LockedType, useTypeLocked } from "../shop/TypeOffer";
import { Button } from "../ui/Button";
import { TabTitle } from "../ui/TabTitle";
import "../level/strings";
import { account, game, useGame, useMe } from "../store/game.ts";
import { offered, usePrefs } from "../store/prefs.ts";
import { easier, next as nextOf, openType, useSkill } from "../store/skill.ts";
import { readText, storeKey } from "../store/storage.ts";
import type { ClientType, ViewProps } from "../types/registry";
import { LevelSkeleton } from "./LevelSkeleton";

type Parts = {
  core: LevelType;
  client: ClientType | undefined;
  View: ComponentType<ViewProps> | undefined;
};

type Official = Parts & {
  level: LevelData;
  /** The type's levels: one solved (on any device) means it was played. Empty: they did not load. */
  siblings: readonly LevelEntry[];
  /** The one that follows in the level's own file, whatever its difficulty. */
  next: string | undefined;
};

/** The run and the dialog come with it: official play never loads them. */
type Community = Parts &
  CommunityLevel & {
    createRun: typeof communityRun;
    Report: typeof ReportDialog;
    /** Only on the player's own level. */
    Edit?: typeof EditCopy;
  };

type Loaded = Official | Community | "missing" | "gone";

/** Fetches the one level; every module loads lazily so a click never waits on them. */
async function load(id: string | undefined): Promise<Loaded> {
  if (id !== undefined && isCreationId(id)) return loadCommunity(id);
  if (!LevelId.safeParse(id).success || id === undefined) return "missing";
  const [body, { levelType }, { clientType }] = await Promise.all([
    levelBody(id),
    import("../../core/registry.ts"),
    import("../types/registry"),
  ]);
  if (!body) return "missing";
  const { level, next } = body;
  const core = levelType(level.type);
  if (!core) return "missing";
  const client = clientType(level.type);
  const [view, siblings] = await Promise.all([
    client?.view(),
    typeLevels(level.type).catch(() => []), // the level can be played without
  ]);
  return { level, core, client, View: view?.default, siblings, next };
}

async function loadCommunity(id: string): Promise<Loaded> {
  const [
    found,
    { communityRun },
    { ReportDialog },
    { levelType },
    { clientType },
  ] = await Promise.all([
    import("../community/data.ts").then((m) => m.communityLevel(id)),
    import("../community/run-community.ts"),
    import("../community/ReportDialog"),
    import("../../core/registry.ts"),
    import("../types/registry"),
  ]);
  if (found === "gone") return "gone";
  const core = levelType(found.level.type);
  if (!core) return "missing";
  const client = clientType(found.level.type);
  const [view, edit] = await Promise.all([
    client?.view(),
    found.mine ? import("../community/EditCopy") : undefined,
  ]);
  return {
    ...found,
    core,
    client,
    View: view?.default,
    createRun: communityRun,
    Report: ReportDialog,
    Edit: edit?.EditCopy,
  };
}

export function Level({ id }: { id?: string }) {
  const t = useT();
  const admin = useAdmin();
  const locked = useTypeLocked();
  // ?play=1: play even a solved level; ?day=: a past Puzzle of the Day.
  const { play, day } = useLocation().query;
  const [state, setState] = useState<Loaded | "failed" | null>(null);
  useEffect(() => {
    let live = true;
    setState(null);
    load(id).then(
      (r) => live && setState(r),
      () => live && setState("failed"),
    );
    return () => {
      live = false;
    };
  }, [id]);

  if (state === "missing" || state === "gone" || state === "failed") {
    const why = t(state === "gone" ? "made.gone" : "level.notFound");
    return (
      <section class="page-body">
        <TabTitle text={why} />
        <h1 class="page-title">{why}</h1>
        <a class="back" href="/">
          {t("nav.home")}
        </a>
      </section>
    );
  }
  // Never the old level under a new address.
  if (state === null || state.level.id !== id) return <LevelSkeleton />;
  if (state.client && locked(state.level.type)) {
    return <LockedType type={state.level.type} client={state.client} />;
  }
  if ("createRun" in state) {
    return (
      <MadeLevel
        key={`${id} ${play}`}
        {...state}
        replay={play === "1"}
        admin={admin}
      />
    );
  }
  return (
    <GuestGate
      key={`${id} ${play} ${day}`}
      {...state}
      replay={play === "1"}
      dailyDay={day}
      admin={admin}
    />
  );
}

type OfficialProps = Official & {
  replay: boolean;
  dailyDay?: string;
  admin: boolean;
};

/**
 * A sign-in still being finished (the key is start.ts's): the player only
 * looks like a guest until the server has said who it is.
 */
const signingIn = () => readText(storeKey("signingIn")) === "1";

/**
 * The board, or for a guest at the limit the way to sign in. Keyed by the
 * level and how it is played: one run for each.
 */
function GuestGate(props: OfficialProps) {
  const { level, siblings } = props;
  const t = useT();
  const me = useMe();
  const { solves } = useGame();
  // Once open it stays so: a solve, also in another tab, takes no board away.
  const open = useRef(false);
  open.current ||=
    me !== null || !guestLocked(siblings, solves, level.id) || signingIn();
  if (open.current) return <OfficialLevel {...props} />;
  const title = t("level.signIn");
  return (
    <section class="page-body">
      <TabTitle text={title} />
      <h1 class="page-title">{title}</h1>
      <div class="profile__guest">
        <p>{t("level.signInText", { n: String(GUEST_LEVELS) })}</p>
        <Button onClick={openSignIn}>{t("signIn.button")}</Button>
      </div>
      <a class="back" href="/">
        {t("nav.home")}
      </a>
    </section>
  );
}

function OfficialLevel({
  level,
  core,
  client,
  View,
  siblings,
  next,
  replay,
  dailyDay,
  admin,
}: OfficialProps) {
  const prefs = usePrefs();
  const bands = offered(prefs);
  const { solves } = useGame();
  useSkill(); // renders again when it moves: the picks below follow it
  useEffect(() => {
    if (siblings.length > 0) openType(level.type, siblings, solves);
  }, [solves]);
  const place = siblings.findIndex((l) => l.id === level.id);
  const picks = !dailyDay && place >= 0;
  const pickFrom = [level.type, siblings, solves, bands] as const;
  // From the archive: the one after it, but a super hard one (they follow the
  // hard ones) only for a player who turned them on. Without the list: the
  // file's own next.
  const after =
    place >= 0
      ? siblings
          .slice(place + 1)
          .find((l) => prefs.superhard || l.difficulty !== "superhard")?.id
      : next;
  const following = picks ? nextOf(...pickFrom, level.id) : after;
  const lighter =
    picks && !Object.hasOwn(solves, level.id)
      ? easier(...pickFrom, level.id)
      : undefined;
  // Once: the board and an open dialog depend on it staying the same.
  const run = useMemo(
    () =>
      officialRun(level, {
        dailyDay,
        feedback: ({ onClose }) => (
          <FeedbackDialog
            level={level}
            typeName={client?.name.en ?? level.type}
            onClose={onClose}
          />
        ),
      }),
    [],
  );
  return (
    <LevelShell
      level={level}
      run={run}
      typeName={client?.name}
      art={client?.art}
      accent={client?.accent}
      is3d={client?.is3d}
      boardHint={!!client?.boardHint}
      help={
        client && {
          guide: client.guide,
          complex: client.complexGuide,
          auto: () =>
            shouldAutoOpen(level.type) &&
            !siblings.some((l) => Object.hasOwn(game.state().solves, l.id)),
        }
      }
      verify={(submission) => core.verify(level, submission)}
      next={following}
      easier={lighter}
      afterSolve={(first) => <RateRow level={level} first={first} />}
      replay={replay}
      counted
      solution={admin ? () => core.solution(level.data) : undefined}
    >
      {(api) => View && <View level={level} {...api} />}
    </LevelShell>
  );
}

/** A player's level. Keyed as the official ones. */
function MadeLevel({
  level: file,
  title,
  author,
  authorId,
  mine,
  past,
  createRun,
  Report,
  Edit,
  core,
  client,
  View,
  replay,
  admin,
}: Community & { replay: boolean; admin: boolean }) {
  // No type reads the number and day that only official levels have.
  const level = file as LevelData;
  // Once: the board and an open dialog depend on it staying the same.
  const run = useMemo(
    () =>
      createRun(level, {
        title,
        author,
        authorId,
        past,
        signedIn: () => account.me() !== null,
        feedback: mine
          ? undefined
          : ({ onClose }) => <Report id={level.id} onClose={onClose} />,
      }),
    [],
  );
  return (
    <LevelShell
      level={level}
      run={run}
      typeName={client?.name}
      art={client?.art}
      accent={client?.accent}
      is3d={client?.is3d}
      boardHint={!!client?.boardHint}
      help={
        client && {
          guide: client.guide,
          complex: client.complexGuide,
          auto: () => shouldAutoOpen(level.type),
        }
      }
      verify={(submission) => core.verify(level, submission)}
      replay={replay}
      counted
      tool={Edit && <Edit id={level.id} title={title} />}
      feedbackLabel="report.button"
      solution={admin ? () => core.solution(level.data) : undefined}
    >
      {(api) => View && <View level={level} {...api} />}
    </LevelShell>
  );
}
