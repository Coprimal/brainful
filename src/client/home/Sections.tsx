import { useEffect, useRef, useState } from "preact/hooks";
import { addDays, utcDay } from "../../core/day.ts";
import { levelsSolved } from "../../core/doors.ts";
import { typePrice } from "../../core/economy/rules.ts";
import type { LevelEntry } from "../../core/level.ts";
import { streakNow } from "../account/PlayerBar";
import { api } from "../api.ts";
import { BoardRows, boardHref, TABS, useBoard } from "../boards/Board";
import { Pick } from "../daily/Picks";
import { addMessages, useT } from "../i18n";
import { Stars } from "../level/Hints";
import { BLIND } from "../level/verdict.ts";
import { useTypeLocked } from "../shop/TypeOffer";
import { useGame, useMe } from "../store/game.ts";
import { isRecord } from "../store/guest.ts";
import { setPrefs, usePrefs } from "../store/prefs.ts";
import { clientTypes, useTypesByName } from "../types/registry.ts";
import { Button } from "../ui/Button";
import { ThreeDChip } from "../ui/Chip";
import { Icon } from "../ui/Icon";
import { searchNames } from "./search.ts";
import "./home.css";

addMessages({
  en: {
    "home.hello": "Hi {name}!",
    "home.streak": "day streak",
    "home.freezes": "freezes",
    "home.stars": "stars",
    "home.solved": "solved",
    "home.types": "Puzzle types",
    "home.only3d": "3D only",
    "home.locked": "Locked",
    "home.search": "Search puzzle types",
    "home.searchClose": "Close search",
    "home.searchHint": "Type a name",
    "home.searchNone": "No puzzle type with that name.",
    "home.new": "{n} new",
    "home.addType": "Add a type",
    "home.addTypeTip":
      "Miss a kind of puzzle here? The guide on GitHub shows how to build it, or where to send us just the idea.",
    "home.progress": "Your progress",
    "home.favorites": "Favorites",
    "home.showAll": "Show all {n}",
    "home.top.week": "Top this week",
    "home.top.all": "Top of all time",
    "home.boards": "Leaderboards",
    "home.levels": "levels",
    "home.kinds": "puzzle types",
    "home.newLevels": "new this week",
    "home.players": "players",
  },
  vi: {
    "home.hello": "Chào {name}!",
    "home.streak": "ngày liên tiếp",
    "home.freezes": "lượt giữ chuỗi",
    "home.stars": "sao",
    "home.solved": "màn đã giải",
    "home.types": "Các loại trò chơi",
    "home.only3d": "Chỉ 3D",
    "home.locked": "Đang khoá",
    "home.search": "Tìm loại trò chơi",
    "home.searchClose": "Đóng tìm kiếm",
    "home.searchHint": "Gõ tên trò chơi",
    "home.searchNone": "Không có loại nào tên như vậy.",
    "home.new": "{n} mới",
    "home.addType": "Thêm loại mới",
    "home.addTypeTip":
      "Bạn muốn có thêm loại trò chơi ở đây? Hướng dẫn trên GitHub chỉ cách tự làm, hoặc chỗ để gửi riêng ý tưởng.",
    "home.progress": "Tiến độ của bạn",
    "home.favorites": "Yêu thích",
    "home.showAll": "Xem cả {n} màn",
    "home.top.week": "Dẫn đầu tuần này",
    "home.top.all": "Dẫn đầu mọi lúc",
    "home.boards": "Bảng xếp hạng",
    "home.levels": "màn chơi",
    "home.kinds": "loại trò chơi",
    "home.newLevels": "màn mới tuần này",
    "home.players": "người chơi",
  },
});

export type Levels = readonly LevelEntry[] | undefined;

/**
 * The day of the first public release: its own levels are never "new". Not
 * released yet, so nothing is; set the real date when the site goes public.
 */
const LAUNCH = "9999-12-31";

/** Added after the launch and in the last 7 days, today included. */
const isNew = (level: LevelEntry) =>
  level.added > LAUNCH && level.added > addDays(utcDay(Date.now()), -7);

/**
 * A player's greeting, and what they have so far once there is something. A
 * guest's page starts with the puzzles: its heading is for screen readers.
 */
export function Greeting() {
  const t = useT();
  const me = useMe();
  const state = useGame();
  const { current, freezes } = streakNow(state);
  const solved = levelsSolved(state.solves, me !== null);
  const stats = [
    ["flame", current, "home.streak"],
    ...(freezes > 0 ? [["snowflake", freezes, "home.freezes"] as const] : []),
    ["star", state.balance, "home.stars"],
    ["check", solved, "home.solved"],
  ] as const;
  const title = me ? (
    <h1 class="page-title">{t("home.hello", { name: me.nickname })}</h1>
  ) : (
    <h1 class="sr-only">Brainful</h1>
  );
  if (!me && solved === 0) return title;
  return (
    <header class="home__hello">
      {title}
      {(me || solved > 0) && (
        <a class="home__stats" href="/profile">
          {stats.map(([icon, value, label]) => (
            <span key={icon} class="home__stat">
              <Icon
                name={icon}
                size={16}
                filled={icon === "flame" || icon === "star"}
                class={`stat__${icon}`}
              />
              <strong>{value}</strong> {t(label)}
            </span>
          ))}
        </a>
      )}
    </header>
  );
}

/** How to build a type; its first line links to the form for an idea. */
const ADD_TYPE =
  "https://github.com/Coprimal/brainful/blob/main/CONTRIBUTING.md#add-a-puzzle-type";

/**
 * Keeps the page tall enough for where it is scrolled to: with fewer cards the
 * browser would move the view up. Call before the cards change.
 */
function holdView() {
  const app = document.getElementById("app");
  if (app) app.style.minHeight = `${scrollY + innerHeight}px`;
}

/** The next page has its own height. */
function releaseView() {
  document.getElementById("app")?.style.removeProperty("min-height");
}

/**
 * One card per puzzle type, by name: how far the player is and what is new.
 * The switch leaves only the 3D ones, the search those with a name like it.
 */
export function TypeCards({ levels }: { levels: Levels }) {
  const t = useT();
  const { solves } = useGame();
  const { only3d } = usePrefs();
  const locked = useTypeLocked();
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => releaseView, []);
  const types = useTypesByName();
  const offered = only3d ? types.filter(([, type]) => type.is3d) : types;
  const named = searchNames(offered, query, ([, type]) => t(type.name));
  // Nothing in the player's language: maybe a name in another one
  const shown =
    named.length > 0
      ? named
      : searchNames(offered, query, ([, type]) =>
          Object.values(type.name).join(" "),
        );
  const toggleSearch = () => {
    // At once, not after the render: else a phone shows no keyboard
    (searching ? button : input).current?.focus({ preventScroll: true });
    setSearching(!searching);
    setQuery("");
  };
  return (
    <section class="home__part">
      <h2 class="section-title home__types">
        <span>
          {t("home.types")} <span class="home__count">{shown.length}</span>
        </span>
        <span class="home__search" data-open={searching}>
          <span class="home__search-clip">
            <input
              ref={input}
              class="input"
              type="text"
              enterkeyhint="search"
              autocomplete="off"
              autocapitalize="off"
              spellcheck={false}
              aria-label={t("home.search")}
              placeholder={t("home.searchHint")}
              tabIndex={searching ? 0 : -1}
              aria-hidden={!searching}
              value={query}
              onInput={(e) => {
                holdView();
                setQuery(e.currentTarget.value);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape" && !e.isComposing) toggleSearch();
              }}
            />
          </span>
        </span>
        <Button
          ref={button}
          variant="icon"
          size="sm"
          icon={searching ? "close" : "search"}
          label={t(searching ? "home.searchClose" : "home.search")}
          class="home__search-button"
          aria-expanded={searching}
          onClick={toggleSearch}
        />
        <label class="switch home__only3d">
          <input
            type="checkbox"
            role="switch"
            aria-label={t("home.only3d")}
            aria-checked={only3d}
            checked={only3d}
            onChange={(e) => {
              holdView();
              setPrefs({ only3d: e.currentTarget.checked });
            }}
          />
          <span class="home__only3d-full">{t("home.only3d")}</span>
          <span class="home__only3d-short">3D</span>
        </label>
      </h2>
      <ul class="tcards">
        {!query && (
          <li key="add" class="tcards__item">
            <a
              class="tcard tcard--add"
              href={ADD_TYPE}
              target="_blank"
              rel="noreferrer"
              data-tip={t("home.addTypeTip")}
            >
              <Icon name="plus" size={28} />
              <span class="tcard__name" data-name={t("home.addType")}>
                {t("home.addType")}
              </span>
            </a>
          </li>
        )}
        {shown.map(([id, type], i) => {
          const all = levels?.filter((l) => l.type === id) ?? [];
          const done = all.filter((l) => Object.hasOwn(solves, l.id)).length;
          const fresh = all.filter(isNew).length;
          const Art = type.art;
          return (
            <li
              key={id}
              class="tcards__item"
              // No waiting in turn while typing
              style={{ "--i": query ? "0" : String(i) }}
            >
              <a
                class="tcard"
                href={`/type/${id}`}
                style={{
                  "--card-accent": type.accent,
                  "--done": String(all.length > 0 ? done / all.length : 0),
                }}
              >
                <span class="tcard__art">
                  <Art size={48} />
                  {type.is3d && <ThreeDChip corner />}
                </span>
                <span class="tcard__name" data-name={t(type.name)}>
                  {t(type.name)}
                </span>
                <span class="tcard__count">
                  {locked(id) ? (
                    <>
                      <Icon name="lock" size={14} title={t("home.locked")} />
                      <Stars n={typePrice(id) ?? 0} />
                    </>
                  ) : levels ? (
                    `${done}/${all.length}`
                  ) : (
                    "\u00a0"
                  )}
                </span>
                <span class="tcard__bar" aria-hidden="true" />
                {fresh > 0 && (
                  <span class="chip tcard__new">
                    {t("home.new", { n: String(fresh) })}
                  </span>
                )}
              </a>
            </li>
          );
        })}
      </ul>
      {shown.length === 0 && <p class="note">{t("home.searchNone")}</p>}
    </section>
  );
}

const RING = 2 * Math.PI * 15;

/** A ring per difficulty; nothing before the first solve. */
export function Progress({ levels }: { levels: Levels }) {
  const t = useT();
  const { solves } = useGame();
  if (BLIND || !levels || Object.keys(solves).length === 0) return null;
  return (
    <section class="home__part">
      <h2 class="section-title">{t("home.progress")}</h2>
      <div class="rings">
        {(["easy", "medium", "hard"] as const).map((difficulty) => {
          const all = levels.filter((l) => l.difficulty === difficulty);
          const done = all.filter((l) => Object.hasOwn(solves, l.id)).length;
          const share = all.length > 0 ? done / all.length : 0;
          return (
            <div key={difficulty} class="ring" data-difficulty={difficulty}>
              <svg viewBox="0 0 36 36" class="ring__svg" aria-hidden="true">
                <circle class="ring__all" cx="18" cy="18" r="15" />
                {done > 0 && (
                  <circle
                    class="ring__done"
                    cx="18"
                    cy="18"
                    r="15"
                    stroke-dasharray={`${share * RING} ${RING}`}
                  />
                )}
              </svg>
              <span class="ring__text">
                <strong>
                  {done}/{all.length}
                </strong>
                {t(`difficulty.${difficulty}`)}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

const FEW = 6;

/** The levels with a heart, the latest first; nothing without one. */
export function Favorites({ levels }: { levels: Levels }) {
  const t = useT();
  const { hearts, solves } = useGame();
  const [all, setAll] = useState(false);
  const byId = new Map(levels?.map((l) => [l.id, l]));
  const liked = [...hearts].reverse().flatMap((id) => byId.get(id) ?? []);
  if (liked.length === 0) return null;
  return (
    <section class="home__part">
      <h2 class="section-title">{t("home.favorites")}</h2>
      <div class="picks">
        {(all ? liked : liked.slice(0, FEW)).map((level) => (
          <Pick
            key={level.id}
            level={level}
            label={!BLIND && t(`difficulty.${level.difficulty}`)}
            done={Object.hasOwn(solves, level.id)}
          />
        ))}
      </div>
      {!all && liked.length > FEW && (
        <Button
          variant="secondary"
          size="sm"
          class="home__all"
          onClick={() => setAll(true)}
        >
          {t("home.showAll", { n: String(liked.length) })}
        </Button>
      )}
    </section>
  );
}

const TOP = 5;

/**
 * The top 5 of the week or of all time, beside the page where there is room;
 * nothing while the board is empty or out of reach. With `type`, of that puzzle
 * type, and it also shows that it loads or is empty.
 */
export function TopFive({
  tab = "week",
  type,
}: {
  tab?: "week" | "all";
  type?: string;
}) {
  const t = useT();
  const name = TABS[tab];
  const { rows, failed } = useBoard(name, type);
  if (!rows?.length && (!type || (!rows && failed))) return null;
  return (
    <section class="home__part home__top">
      <h2 class="section-title">
        {t(`home.top.${tab}`)}
        <a class="more" href={boardHref(tab, type)}>
          <span>{t("home.boards")}</span>
          <Icon name="next" size={14} />
        </a>
      </h2>
      {!rows ? (
        <div class="board" aria-busy="true">
          {Array.from({ length: TOP }, (_, i) => (
            <div key={i} class="skel board__row board__row--wait" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <p class="note">{t("boards.empty")}</p>
      ) : (
        <BoardRows name={name} rows={rows.slice(0, TOP)} />
      )}
    </section>
  );
}

/** How big the place is: levels, types, what is new, players. */
export function SiteStats({ levels }: { levels: Levels }) {
  const t = useT();
  const [players, setPlayers] = useState(0);
  useEffect(() => {
    api("GET", "/api/stats")
      .then((raw) => {
        if (isRecord(raw) && typeof raw.players === "number") {
          setPlayers(raw.players);
        }
      })
      .catch(() => {}); // one number less
  }, []);
  if (!levels) return null;
  const stats = [
    [levels.length, "home.levels"],
    [Object.keys(clientTypes).length, "home.kinds"],
    [levels.filter(isNew).length, "home.newLevels"],
    [players, "home.players"],
  ] as const;
  return (
    <footer class="home__site">
      {stats
        .filter(([n]) => n > 0)
        .map(([n, label]) => (
          <span key={label}>
            <strong>{n}</strong> {t(label)}
          </span>
        ))}
    </footer>
  );
}
