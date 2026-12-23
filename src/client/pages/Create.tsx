import { useEffect, useRef, useState } from "preact/hooks";
import { useLocation } from "preact-iso";
import { openSignIn } from "../account/SignIn";
import { useAdmin } from "../admin.ts";
import { api } from "../api.ts";
import {
  challengeOf,
  DeleteDialog,
  TakeDownDialog,
  useNewDraft,
} from "../create/actions.tsx";
import { creationsPath, draftsClosing } from "../create/draft.ts";
import {
  type Entry,
  fetchEntries,
  newLevel,
  titlesOf,
} from "../create/entries.ts";
import { useOwner } from "../create/owner.ts";
import { readAdded } from "../create/publish.ts";
import "../create/create.css";
import "../create/strings.ts";
import { nextUntitled, untitledNumber } from "../create/untitled.ts";
import { HelpDialog } from "../help/HelpDialog";
import "../home/home.css";
import { useLocale, useT } from "../i18n";
import { LoadFailed } from "../level/LevelList";
import { type ShareData, ShareSheet, systemShare } from "../level/Share";
import "../shop/shop.css";
import { type ClientType, clientType, clientTypes } from "../types/registry.ts";
import { Button } from "../ui/Button";
import { DifficultyChip } from "../ui/Chip";
import type { IconName } from "../ui/Icon";
import { Menu, type MenuItem } from "../ui/Menu";

/** /create: the player's own levels (or the admin's), and a new one. */
export function Create() {
  const t = useT();
  const owner = useOwner();
  return (
    <section class="page-body create">
      <h1 class="page-title">{t("create.title")}</h1>
      <AddedLine />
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

/** /create?added=…&no=…: the admin has just added a main level (Edit.tsx). */
function AddedLine() {
  const t = useT();
  const locale = useLocale();
  const admin = useAdmin();
  const { query } = useLocation();
  const added = admin ? readAdded(query.added, query.no) : null;
  // A new level's id is its type's, a dash and six characters.
  const type = added && clientType(added.id.slice(0, -7));
  if (!type) return null;
  return (
    <p class="create__added" role="status">
      {t("create.added", { level: `${type.name[locale]} #${added.no}` })}{" "}
      <a href={`/play/${added.id}`}>{t("create.look")}</a>
    </p>
  );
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
  /** After a change on the server: shown at once, then loaded again. */
  const change = (next: (entries: Entry[]) => Entry[]) => {
    show(next(seen?.entries ?? []));
    load();
  };
  return { entries, failed, load, change };
}

const EDITABLE = Object.entries<ClientType>(clientTypes).flatMap(
  ([id, { editor, ...type }]) => (editor ? [{ id, editor, ...type }] : []),
);

function MyLevels({ player }: { player: string }) {
  const t = useT();
  const locale = useLocale();
  const { entries, failed, load, change } = useMyLevels(player);
  const { busy, make } = useNewDraft();
  const word = t("create.untitled");
  const [deleting, setDeleting] = useState<Entry | null>(null);
  const [takingDown, setTakingDown] = useState<Entry | null>(null);
  const [sharing, setSharing] = useState<ShareData | null>(null);
  /** The type whose guide is open. */
  const [helping, setHelping] = useState<ClientType>();

  const share = async (entry: Entry) => {
    const data = challengeOf(entry, t, locale);
    if ((await systemShare(data)) === "none") setSharing(data);
  };

  const list = (statuses: string[], none: string) => {
    const some =
      entries && statuses.flatMap((s) => entries.filter((e) => e.status === s));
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
            onDelete={() => setDeleting(entry)}
            onShare={() => share(entry)}
            onTakeDown={() => setTakingDown(entry)}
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
                    make(id, () => newLevel(player, id, editor, word))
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
            {list(["draft"], "create.noDrafts")}
          </section>
          <section class="home__part">
            <h2 class="section-title">{t("create.published")}</h2>
            {list(["published", "withdrawn", "removed"], "create.noPublished")}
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
          onDeleted={() =>
            change((all) => all.filter((e) => e.id !== deleting.id))
          }
          onClose={() => setDeleting(null)}
        />
      )}
      {takingDown && (
        <TakeDownDialog
          id={takingDown.id}
          owner={player}
          title={takingDown.title}
          onTakenDown={() =>
            change((all) =>
              all.map((e) =>
                e.id === takingDown.id
                  ? { ...e, status: "withdrawn", difficulty: null }
                  : e,
              ),
            )
          }
          onClose={() => setTakingDown(null)}
        />
      )}
      {sharing && (
        <ShareSheet
          data={sharing}
          onShared={() => {}} // counts toward no badge
          onClose={() => setSharing(null)}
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
  onShare,
  onTakeDown,
}: {
  entry: Entry;
  /** What waits for a new draft: this level's copy when it is its id. */
  busy: string | null;
  onCopy(): void;
  onDelete(): void;
  onShare(): void;
  onTakeDown(): void;
}) {
  const t = useT();
  const locale = useLocale();
  const type = clientType(entry.type);
  const Art = type?.art;
  const title = entry.title || t("create.untitled");
  const date = new Date(entry.at).toLocaleDateString(locale, {
    dateStyle: "medium",
  });
  const { status, plays, solves, removedReason } = entry;
  const state =
    status === "published"
      ? t(plays === 1 ? "create.playedOnce" : "create.played", {
          plays: String(plays),
          solves: String(solves),
        })
      : status === "withdrawn"
        ? t("create.takenDown")
        : status === "removed"
          ? t(`create.removed.${removedReason ?? "other"}`)
          : !type?.editor && t("create.noEditor");
  const open =
    status === "draft"
      ? { text: t("create.open"), href: `/create/${entry.id}` }
      : status === "published"
        ? { text: t("create.play"), href: `/play/${entry.id}` }
        : undefined;
  const item = (key: string, icon: IconName, onPick: () => void): MenuItem => ({
    key,
    text: t(`create.${key}`),
    icon,
    onPick,
  });
  const items = [
    ...(status === "published" ? [item("share", "share", onShare)] : []),
    // The server gives no copy of what the admin removed.
    ...(status !== "removed" ? [item("copy", "copy", onCopy)] : []),
    ...(status === "published" ? [item("takeDown", "close", onTakeDown)] : []),
    ...(status === "draft" ? [item("delete", "trash", onDelete)] : []),
  ];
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
        {state && <p class="note">{state}</p>}
      </div>
      {items.length > 0 && (
        <div class="made__actions">
          {open && (
            <a
              class="btn btn--secondary btn--sm"
              href={open.href}
              aria-label={`${open.text}: ${title}`}
            >
              {open.text}
            </a>
          )}
          <Menu
            icon="more"
            label={`${t("create.more")}: ${title}`}
            tip={t("create.more")}
            disabled={busy !== null}
            busy={busy === entry.id}
            items={items}
          />
        </div>
      )}
    </li>
  );
}
