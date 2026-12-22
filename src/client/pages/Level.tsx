import type { ComponentType } from "preact";
import { useEffect, useState } from "preact/hooks";
import { useLocation } from "preact-iso";
import { type Level as LevelData, LevelId } from "../../core/level.ts";
import type { LevelType } from "../../core/registry.ts";
import { useAdmin } from "../admin.ts";
import { shouldAutoOpen } from "../help/seen";
import { useT } from "../i18n";
import { levelBody, typeLevels } from "../level/data.ts";
import { LevelShell } from "../level/LevelShell";
import "../level/strings";
import { game } from "../store/game.ts";
import type { ClientType, ViewProps } from "../types/registry";
import { LevelSkeleton } from "./LevelSkeleton";

type Loaded = {
  level: LevelData;
  core: LevelType;
  client: ClientType | undefined;
  View: ComponentType<ViewProps> | undefined;
  /** The type's levels: one solved (on any device) means it was played. */
  siblings: readonly string[];
  next: string | undefined;
};

/** Fetches the one level; every module loads lazily so a click never waits on them. */
async function load(id: string | undefined): Promise<Loaded | "missing"> {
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
  const [view, entries] = await Promise.all([
    client?.view(),
    typeLevels(level.type).catch(() => []), // only the guide depends on it
  ]);
  const siblings = entries.map((e) => e.id);
  return { level, core, client, View: view?.default, siblings, next };
}

export function Level({ id }: { id?: string }) {
  const t = useT();
  const admin = useAdmin();
  // ?play=1: play even a solved level; ?day=: a past Puzzle of the Day.
  const { play, day } = useLocation().query;
  const [state, setState] = useState<Loaded | "missing" | "failed" | null>(
    null,
  );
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

  if (state === "missing" || state === "failed") {
    return (
      <section class="page-body">
        <h1 class="page-title">{t("level.notFound")}</h1>
        <a class="back" href="/">
          {t("nav.home")}
        </a>
      </section>
    );
  }
  // Never the old level under a new address.
  if (state === null || state.level.id !== id) return <LevelSkeleton />;
  const { level, core, client, View, siblings, next } = state;
  return (
    <LevelShell
      key={`${level.id} ${play} ${day}`}
      level={level}
      typeName={client?.name}
      accent={client?.accent}
      boardHint={!!client?.boardHint}
      help={
        client && {
          guide: client.guide,
          complex: client.complexGuide,
          auto: () =>
            shouldAutoOpen(level.type) &&
            !siblings.some((id) => Object.hasOwn(game.state().solves, id)),
        }
      }
      verify={(submission) => core.verify(level, submission)}
      next={next}
      replay={play === "1"}
      dailyDay={day}
      solution={admin ? () => core.solution(level.data) : undefined}
    >
      {(api) => View && <View level={level} {...api} />}
    </LevelShell>
  );
}
