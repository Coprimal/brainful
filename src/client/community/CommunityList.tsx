import { useEffect, useState } from "preact/hooks";
import type { Difficulty } from "../../core/level.ts";
import { api } from "../api.ts";
import "../create/strings.ts";
import { addMessages, useLocale, useT } from "../i18n";
import { ListSkeleton, LoadFailed } from "../level/LevelList";
import { clientType } from "../types/registry.ts";
import { DifficultyChip } from "../ui/Chip";
import { Icon } from "../ui/Icon";
import { Pager } from "../ui/Pager";
import "./community.css";
import {
  COMMUNITY_PAGE,
  type Entry,
  FILTERS,
  type Listing,
  listPath,
  type Of,
  readListing,
  solvedPercent,
} from "./listing.ts";
import "./strings.ts";

addMessages({
  en: {
    "clist.by": "by {name}",
    "clist.unplayed": "No plays yet",
    "clist.one": "1 play · {percent}% solved",
    "clist.many": "{n} plays · {percent}% solved",
    "clist.none": "No community levels here yet. Make the first one!",
    "clist.noneOf": "No community levels of this difficulty yet.",
    "clist.noneShown": "No community levels of the shown difficulties yet.",
    "clist.noneBy": "No published levels yet.",
  },
  vi: {
    "clist.by": "của {name}",
    "clist.unplayed": "Chưa có ai chơi",
    "clist.one": "1 lượt chơi · {percent}% giải được",
    "clist.many": "{n} lượt chơi · {percent}% giải được",
    "clist.none": "Chưa có màn nào của cộng đồng. Hãy tạo màn đầu tiên nhé!",
    "clist.noneOf": "Cộng đồng chưa có màn nào ở độ khó này.",
    "clist.noneShown": "Cộng đồng chưa có màn nào ở các độ khó đang hiện.",
    "clist.noneBy": "Chưa đăng màn nào.",
  },
});

/**
 * A page of the players' levels, of one type or one author, with its waiting, empty and failed
 * looks. Its `key` is the filter and the sort, so the pager stays while another
 * page of the same list loads.
 */
export function CommunityList({
  of,
  difficulties,
  sort,
  page: asked,
  href,
  onList,
}: {
  of: Of;
  /** Only these; left out: all. */
  difficulties?: readonly Difficulty[];
  sort?: "played";
  page: number;
  href(page: number): string;
  /** Each answer, for what the page says above the list. */
  onList?(list: Listing | undefined): void;
}) {
  const t = useT();
  const path = listPath(of, { difficulties, sort, page: asked });
  /** The last answer and what it is for; without a `list` it failed. */
  const [got, setGot] = useState<{ path: string; list?: Listing }>();
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let live = true; // only the newest answer counts
    api("GET", path).then(
      (raw) => {
        if (!live) return;
        const list = readListing(raw);
        setGot({ path, list });
        onList?.(list);
      },
      () => live && setGot({ path }),
    );
    return () => {
      live = false;
    };
  }, [path, tries]);

  // Never another page's levels under this one's number.
  const now = got?.path === path ? got : undefined;
  const total = got?.list?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / COMMUNITY_PAGE));
  // Past the end the server answers with the last page.
  const page = Math.min(pages, asked);
  const entries = now?.list?.entries;
  return (
    <div class="clist">
      {!now && (
        <ListSkeleton
          count={
            total > 0
              ? Math.min(COMMUNITY_PAGE, total - (page - 1) * COMMUNITY_PAGE)
              : 6
          }
        />
      )}
      {now && !entries && (
        <LoadFailed
          onRetry={() => {
            setGot(undefined);
            setTries(tries + 1);
          }}
        />
      )}
      {entries?.length === 0 && (
        <p class="note">
          {t(
            "player" in of
              ? "clist.noneBy"
              : !difficulties || difficulties.length === FILTERS.length
                ? "clist.none"
                : difficulties.length === 1
                  ? "clist.noneOf"
                  : "clist.noneShown",
          )}
        </p>
      )}
      {entries && entries.length > 0 && (
        <ul class="lcards">
          {entries.map((entry) => (
            <Card key={entry.id} entry={entry} named={"type" in of} />
          ))}
        </ul>
      )}
      <Pager page={page} pages={pages} href={href} />
    </div>
  );
}

/**
 * As in LevelCards, with the player's title in place of the number; under it
 * the author's name, or the type's on the author's own page.
 */
function Card({ entry, named }: { entry: Entry; named: boolean }) {
  const t = useT();
  const locale = useLocale();
  const { id, title, difficulty, author, plays, solves } = entry;
  const client = clientType(entry.type);
  if (!client) return null; // a type this version does not know
  const Art = client.art;
  return (
    <li class="lcard__item">
      <a
        class="lcard__card"
        href={`/play/${id}`}
        style={{ "--card-accent": client.accent }}
      >
        <span class="lcard__head">
          <span class="lcard__art">
            <Art size={48} />
          </span>
          <span class="lcard__meta">
            <span class="lcard__type clist__line">
              {title || t("create.untitled")}
            </span>
            <span class="note clist__line">
              {named
                ? t("clist.by", { name: author || t("made.deleted") })
                : client.name[locale]}
            </span>
          </span>
        </span>
        <span class="lcard__body">
          <span class="clist__facts">
            <DifficultyChip difficulty={difficulty} />
            <span class="note clist__line">
              {plays === 0
                ? t("clist.unplayed")
                : t(plays === 1 ? "clist.one" : "clist.many", {
                    n: String(plays),
                    percent: String(solvedPercent(plays, solves)),
                  })}
            </span>
          </span>
          <span class="lcard__play">
            {t("list.play")}
            <Icon name="next" size={14} class="lcard__go" />
          </span>
        </span>
      </a>
    </li>
  );
}
