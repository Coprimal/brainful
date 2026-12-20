import type { ComponentType } from "preact";
import { useEffect, useState } from "preact/hooks";
import { type Level as LevelData, LevelId } from "../../core/level.ts";
import type { LevelType } from "../../core/registry.ts";
import { useT } from "../i18n";
import { LevelShell } from "../level/LevelShell";
import "../level/strings";
import type { ClientType, ViewProps } from "../types/registry";

type Loaded = {
  level: LevelData;
  core: LevelType;
  client: ClientType | undefined;
  View: ComponentType<ViewProps> | undefined;
};

/** Looks the level up; every module loads lazily so a click never waits on them. */
async function load(id: string | undefined): Promise<Loaded | "missing"> {
  if (!LevelId.safeParse(id).success || id === undefined) return "missing";
  const [{ levels }, { levelType }, { clientType }] = await Promise.all([
    import("~levels"),
    import("../../core/registry.ts"),
    import("../types/registry"),
  ]);
  const level = levels.get(id);
  const core = level && levelType(level.type);
  if (!level || !core) return "missing";
  const client = clientType(level.type);
  const View = client && (await client.view()).default;
  return { level, core, client, View };
}

export function Level({ id }: { id?: string }) {
  const t = useT();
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
  if (state === null) {
    return (
      <section class="shell shell--wait" aria-busy="true">
        <div class="shell__stage">
          <span class="wait" role="status" aria-label={t("common.loading")}>
            <span class="spinner" />
          </span>
        </div>
      </section>
    );
  }
  const { level, core, client, View } = state;
  return (
    <LevelShell
      key={level.id}
      level={level}
      typeName={client?.name}
      accent={client?.accent}
      verify={(submission) => core.verify(level, submission)}
    >
      {(api) => View && <View level={level} {...api} />}
    </LevelShell>
  );
}
