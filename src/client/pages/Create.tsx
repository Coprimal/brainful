import { useEffect, useRef, useState } from "preact/hooks";
import type { Difficulty } from "../../core/level.ts";
import { openSignIn } from "../account/SignIn";
import { api } from "../api.ts";
import { DeleteDialog, useNewDraft } from "../create/actions.tsx";
import { creationsPath, draftsClosing } from "../create/draft.ts";
import { useOwner } from "../create/owner.ts";
import "../create/create.css";
import "../create/strings.ts";
import { nextUntitled, untitledNumber } from "../create/untitled.ts";
import { HelpDialog } from "../help/HelpDialog";
import "../home/home.css";
import { useLocale, useT } from "../i18n";
import { LoadFailed } from "../level/LevelList";
import "../shop/shop.css";
import { isRecord } from "../store/guest.ts";
import { type ClientType, clientType, clientTypes } from "../types/registry.ts";
import { Button } from "../ui/Button";
import { DifficultyChip } from "../ui/Chip";
import { Menu } from "../ui/Menu";

/** /create: the player's own levels (or the admin's), and a new one. */
export function Create() {
  const t = useT();
  const owner = useOwner();
  return (
    <section class="page-body create">
      <h1 class="page-title">{t("create.title")}</h1>
      {owner && <MyLevels key={owner.id} player={owner.id} />}
      {owner === undefined && (
        <span class="wait" role="status" aria-label={t("common.loading")}>
          <span class="spinner" />
        </span>
      )}
      {owner === null && (
        <div class="profile__guest">
          <p>{t("create.guest")}</p>
          <Button onClick={openSignIn}>{t("signIn.button")}</Button>
        </div>
      )}
    </section>
  );
}

type Entry = {
  id: string;
  type: string;
  title: string;
  status: string;
  /** Null for a draft. */
  difficulty: Difficulty | null;
  /** Published, or last edited; epoch milliseconds. */
  at: number;
};

const DIFFICULTIES = ["easy", "medium", "hard"] as const;

function readEntry(v: unknown): Entry[] {
  if (!isRecord(v)) return [];
  const { id, type, title, status, difficulty, updatedAt, publishedAt } = v;
  return typeof id === "string" &&
    typeof type === "string" &&
    typeof title === "string" &&
    typeof status === "string" &&
    typeof updatedAt === "number"
    ? [
        {
          id,
          type,
          title,
          status,
          difficulty: DIFFICULTIES.find((d) => d === difficulty) ?? null,
          at: typeof publishedAt === "number" ? publishedAt : updatedAt,
        },
      ]
    : [];
}

async function fetchEntries(player: string): Promise<Entry[]> {
  const raw = await api("GET", creationsPath(player));
  const list = isRecord(raw) && Array.isArray(raw.entries);
  return (list ? (raw.entries as unknown[]) : []).flatMap(readEntry);
}

/** The last answer of this visit: shown at once, then brought up to date. */
let seen: { player: string; entries: Entry[] } | undefined;

function useMyLevels(player: string) {
  const [entries, setEntries] = useState(
    seen?.player === player ? seen.entries : undefined,
  );
  const [failed, setFailed] = useState(false);
  const turn = useRef(0); // only the newest answer counts
  const show = (next: Entry[]) => {
    seen = { player, entries: next };
    setEntries(next);
  };
  const load = () => {
    const at = ++turn.current;
    setFailed(false);
    fetchEntries(player).then(
      (entries) => at === turn.current && show(entries),
      () => at === turn.current && setFailed(true),
    );
  };
  useEffect(() => {
    load();
    // The editor may still be saving its last edit: then once more after it.
    draftsClosing()?.then(() => turn.current > 0 && load());
    return () => {
      turn.current = -1;
    };
  }, []);
  const drop = (id: string) => {
    show((seen?.entries ?? []).filter((e) => e.id !== id));
    load();
  };
  return { entries, failed, load, drop };
}

const titlesOf = (entries: Entry[]) => entries.map((e) => e.title);

const EDITABLE = Object.entries<ClientType>(clientTypes).flatMap(
  ([id, { editor, ...type }]) => (editor ? [{ id, editor, ...type }] : []),
);

function MyLevels({ player }: { player: string }) {
  const t = useT();
  const locale = useLocale();
  const { entries, failed, load, drop } = useMyLevels(player);
  const { busy, make } = useNewDraft();
  const word = t("create.untitled");
  const [deleting, setDeleting] = useState<Entry | null>(null);
  /** The type whose guide is open. */
  const [helping, setHelping] = useState<ClientType>();

  const list = (status: string, none: string) => {
    const some = entries?.filter((e) => e.status === status);
    if (some?.length === 0) return <p class="note">{t(none)}</p>;
    return (
      <ul class="made" aria-busy={!some}>
        {some?.map((entry) => (
          <Made
            key={entry.id}
            entry={entry}
            busy={busy}
            onCopy={() =>
              make(entry.id, async () => {
                await draftsClosing(); // its last edit belongs in the copy
                const all = await fetchEntries(player);
                const { title } = all.find((e) => e.id === entry.id) ?? entry;
                const body =
                  untitledNumber(title, word) === undefined
                    ? {}
                    : { title: nextUntitled(titlesOf(all), word) };
                const path = creationsPath(player, `/${entry.id}/copy`);
                return api("POST", path, body);
              })
            }
            onDelete={
              entry.status === "draft" ? () => setDeleting(entry) : undefined
            }
          />
        )) ?? <li class="skel made__wait" />}
      </ul>
    );
  };

  return (
    <>
      <section class="home__part">
        <h2 class="section-title">{t("create.new")}</h2>
        {EDITABLE.length === 0 ? (
          <p class="note">{t("create.soon")}</p>
        ) : (
          <div class="tcards">
            {EDITABLE.map(({ id, editor, name, accent, art: Art }) => (
              <div key={id} class="create__type">
                <button
                  type="button"
                  class="tcard create__tile"
                  style={{ "--card-accent": accent }}
                  disabled={busy !== null}
                  aria-busy={busy === id}
                  onClick={() =>
                    make(id, async () => {
                      // The list as it is now: this page's may be older.
                      const [{ blank }, all] = await Promise.all([
                        editor(),
                        fetchEntries(player),
                      ]);
                      const title = nextUntitled(titlesOf(all), word);
                      const body = { type: id, title, doc: { level: blank() } };
                      return api("POST", creationsPath(player), body);
                    })
                  }
                >
                  <span class="tcard__art">
                    <Art size={48} />
                  </span>
                  <span class="tcard__name">{name[locale]}</span>
                  {busy === id && (
                    <span class="wait create__wait">
                      <span class="spinner" />
                    </span>
                  )}
                </button>
                <Button
                  variant="icon"
                  size="sm"
                  icon="help"
                  class="create__help"
                  label={`${t("level.help")}: ${name[locale]}`}
                  data-tip={t("level.help")}
                  onClick={() => setHelping(clientType(id))}
                />
              </div>
            ))}
          </div>
        )}
      </section>
      {failed && <LoadFailed onRetry={load} />}
      {(entries || !failed) && (
        <>
          <section class="home__part">
            <h2 class="section-title">{t("create.drafts")}</h2>
            {list("draft", "create.noDrafts")}
          </section>
          <section class="home__part">
            <h2 class="section-title">{t("create.published")}</h2>
            {list("published", "create.noPublished")}
          </section>
        </>
      )}
      {helping && (
        <HelpDialog
          guide={helping.guide}
          complex={helping.complexGuide}
          onClose={() => setHelping(undefined)}
        />
      )}
      {deleting && (
        <DeleteDialog
          id={deleting.id}
          owner={player}
          title={deleting.title}
          onDeleted={() => drop(deleting.id)}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  );
}

/** One level: what it is, when, and what to do with it. */
function Made({
  entry,
  busy,
  onCopy,
  onDelete,
}: {
  entry: Entry;
  /** What waits for a new draft: this level's copy when it is its id. */
  busy: string | null;
  onCopy(): void;
  onDelete?(): void;
}) {
  const t = useT();
  const locale = useLocale();
  const type = clientType(entry.type);
  const Art = type?.art;
  const title = entry.title || t("create.untitled");
  const date = new Date(entry.at).toLocaleDateString(locale, {
    dateStyle: "medium",
  });
  return (
    <li class="shop__item">
      <span class="lcard__art" style={type && { "--card-accent": type.accent }}>
        {Art && <Art size={48} />}
      </span>
      <div class="shop__text">
        <h3 class="made__title">{title}</h3>
        <p class="note made__what">
          {type ? type.name[locale] : entry.type} · {date}
          {entry.difficulty && <DifficultyChip difficulty={entry.difficulty} />}
        </p>
        {!type?.editor && <p class="note">{t("create.noEditor")}</p>}
      </div>
      <div class="made__actions">
        <a
          class="btn btn--secondary btn--sm"
          href={`/create/${entry.id}`}
          aria-label={`${t("create.open")}: ${title}`}
        >
          {t("create.open")}
        </a>
        <Menu
          icon="more"
          label={`${t("create.more")}: ${title}`}
          tip={t("create.more")}
          disabled={busy !== null}
          busy={busy === entry.id}
          items={[
            {
              key: "copy",
              text: t("create.copy"),
              icon: "copy",
              onPick: onCopy,
            },
            ...(onDelete
              ? [
                  {
                    key: "delete",
                    text: t("create.delete"),
                    icon: "trash" as const,
                    onPick: onDelete,
                  },
                ]
              : []),
          ]}
        />
      </div>
    </li>
  );
}
