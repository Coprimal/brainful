import type { ComponentChildren, ComponentType } from "preact";
import { useCallback, useEffect, useMemo, useState } from "preact/hooks";
import { doorNo, doorsOpened, GUEST_DOORS } from "../../core/doors.ts";
import type { LevelType } from "../../core/registry.ts";
import { openSignIn } from "../account/SignIn";
import { useAdmin } from "../admin.ts";
import { DoorArt, DoorIcon } from "../doors/Art";
import { type DoorResult, loadDoor, type OpenDoor } from "../doors/data.ts";
import { doorRun } from "../doors/run-door.ts";
import { shouldAutoOpen } from "../help/seen";
import { useT } from "../i18n";
import { LevelShell } from "../level/LevelShell";
import { useGame, useMe } from "../store/game.ts";
import type { ArtProps, ClientType, ViewProps } from "../types/registry";
import { Button } from "../ui/Button";
import { TabTitle } from "../ui/TabTitle";
import { LevelSkeleton } from "./LevelSkeleton";

type Board = OpenDoor & {
  kind: "open";
  core: LevelType;
  client: ClientType | undefined;
  View: ComponentType<ViewProps> | undefined;
};

type Loaded = Board | Exclude<DoorResult, { kind: "open" }>;

/** Every module loads lazily so a click never waits on them. */
async function load(n: string): Promise<Loaded> {
  try {
    const [door, { levelType }, { clientType }] = await Promise.all([
      loadDoor(n),
      import("../../core/registry.ts"),
      import("../types/registry"),
    ]);
    if (door.kind !== "open") return door;
    const core = levelType(door.level.type);
    if (!core) return { kind: "failed" }; // newer than this page
    const client = clientType(door.level.type);
    const view = await client?.view();
    return { ...door, core, client, View: view?.default };
  } catch {
    return { kind: "failed" };
  }
}

/** /doors/<n>: the board behind the door, or why it is not open. */
export function Door({ n = "" }: { n?: string }) {
  const me = useMe();
  const opened = doorsOpened(useGame().solves);
  /** Who asks, and how far they are: another answer may be waiting then. */
  const who = `${me?.id} ${opened}`;
  const [state, setState] = useState<{
    n: string;
    who: string;
    loaded: Loaded;
  } | null>(null);
  // Never the old door under a new address.
  const loaded = state?.n === n ? state.loaded : null;
  // Closed, it is asked for again when `who` changes; a board never is.
  const closed = loaded?.kind === "locked" || loaded?.kind === "no-session";
  const settled = loaded !== null && (!closed || state?.who === who);
  useEffect(() => {
    if (settled) return;
    let live = true;
    load(n).then((loaded) => live && setState({ n, who, loaded }));
    return () => {
      live = false;
    };
  }, [n, settled, closed && who]);

  if (!loaded) return <LevelSkeleton />;
  if (loaded.kind === "open") return <DoorBoard key={n} {...loaded} />;
  return (
    <Closed
      kind={loaded.kind}
      no={doorNo(`door-${n}`)}
      next={opened + 1}
      onRetry={() => setState(null)}
    />
  );
}

/** Keyed by the door: one run for each. */
function DoorBoard({ no, total, level, viewLevel, core, client, View }: Board) {
  const admin = useAdmin();
  // Once: the board and an open dialog depend on it staying the same.
  const run = useMemo(() => doorRun({ no, total, level }), []);
  const Icon = useCallback((p: ArtProps) => <DoorIcon no={no} {...p} />, []);
  return (
    <LevelShell
      level={level}
      run={run}
      typeName={client?.name}
      art={Icon}
      accent={client?.accent}
      boardHint={!!client?.boardHint}
      help={
        client && {
          guide: client.guide,
          complex: client.complexGuide,
          auto: () => shouldAutoOpen(level.type),
        }
      }
      verify={(submission) => core.verify(level, submission)}
      counted
      solution={admin ? () => core.solution(level.data) : undefined}
    >
      {(api) => View && <View level={viewLevel} {...api} />}
    </LevelShell>
  );
}

type ClosedProps = {
  kind: Exclude<Loaded["kind"], "open">;
  /** Null: the address holds no number. */
  no: number | null;
  /** The door that is next for this player. */
  next: number;
  onRetry(): void;
};

/** A door without a board: why, and where to go. */
function Closed({ kind, no, next, onRetry }: ClosedProps) {
  const t = useT();
  const hub = (
    <a class="btn btn--secondary btn--md" href="/doors">
      {t("doors.all")}
    </a>
  );
  const nextDoor = (look: "primary" | "secondary") => (
    <a class={`btn btn--${look} btn--md`} href={`/doors/${next}`}>
      {t("doors.open", { n: String(next) })}
    </a>
  );
  const page = (
    title: string,
    text: string | undefined,
    actions: ComponentChildren,
    art?: ComponentChildren,
  ) => (
    <section class="page-body doors">
      <TabTitle text={title} />
      {art}
      <h1 class="page-title">{title}</h1>
      {text && <p>{text}</p>}
      <div class="doors__more">{actions}</div>
    </section>
  );

  if (kind === "failed") {
    return page(
      t("doors.failed"),
      undefined,
      <>
        {hub}
        <Button onClick={onRetry}>{t("doors.again")}</Button>
      </>,
    );
  }
  if (no === null || (kind === "not-found" && no !== next)) {
    return page(t("doors.none"), undefined, hub);
  }
  if (kind === "not-found") {
    return page(
      t("doors.soon"),
      t("doors.soonText"),
      hub,
      <DoorArt no={no} look="soon" />,
    );
  }
  const art = <DoorArt no={no} look="locked" />;
  if (kind === "no-session") {
    return page(
      t("doors.signIn"),
      t("doors.signInText", { n: String(GUEST_DOORS) }),
      <>
        {next <= GUEST_DOORS ? nextDoor("secondary") : hub}
        <Button onClick={openSignIn}>{t("signIn.button")}</Button>
      </>,
      art,
    );
  }
  return page(
    t("doors.locked", { n: String(no) }),
    t("doors.lockedText"),
    <>
      {hub}
      {nextDoor("primary")}
    </>,
    art,
  );
}
