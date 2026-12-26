import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { useLocation } from "preact-iso";
import { openSettings } from "../account/Settings";
import { openSignIn } from "../account/SignIn";
import { api } from "../api.ts";
import { Board, BoardValue, boardHref, TABS } from "../boards/Board";
import { addMessages, useLocale, useT } from "../i18n";
import type { Me } from "../store/account.ts";
import { useMe } from "../store/game.ts";
import { isRecord } from "../store/guest.ts";
import { clientType, clientTypes } from "../types/registry.ts";
import { Button } from "../ui/Button";
import { pageOf } from "../ui/Pager";
import { TabTitle } from "../ui/TabTitle";

addMessages({
  en: {
    "boards.title": "Leaderboards",
    "boards.week": "This week",
    "boards.all": "All time",
    "boards.daily": "Today's puzzle",
    "boards.iq": "IQ test",
    "boards.doors": "Doors",
    "boards.weekText": "Stars earned since Monday.",
    "boards.allText": "Every star ever earned.",
    "boards.weekTypeText": "{type}: stars earned since Monday.",
    "boards.allTypeText": "{type}: every star ever earned.",
    "boards.types": "Puzzle type",
    "boards.allTypes": "All",
    "boards.dailyText": "The fastest on today's Puzzle of the Day.",
    "boards.iqText":
      "The average of each player's last 3 tests, from the last 12 weeks.",
    "boards.takeIq": "Take the IQ test",
    "boards.doorsText": "The most doors opened.",
    "boards.guest":
      "You are playing as a guest. Sign in to get your place on the boards.",
    "boards.hidden": 'Others see you as "Anonymous player".',
    "boards.settings": "Change how others see you",
    "boards.hide": "Change your name or go anonymous",
    "boards.mine": "Your rank",
    "boards.unranked": "Not on this board yet",
  },
  vi: {
    "boards.title": "Bảng xếp hạng",
    "boards.week": "Tuần này",
    "boards.all": "Mọi lúc",
    "boards.daily": "Câu đố hôm nay",
    "boards.iq": "Kiểm tra IQ",
    "boards.doors": "Cửa",
    "boards.weekText": "Số sao kiếm được từ thứ Hai.",
    "boards.allText": "Tổng số sao từng kiếm được.",
    "boards.weekTypeText": "{type}: số sao kiếm được từ thứ Hai.",
    "boards.allTypeText": "{type}: tổng số sao từng kiếm được.",
    "boards.types": "Loại trò chơi",
    "boards.allTypes": "Tất cả",
    "boards.dailyText": "Nhanh nhất với Câu đố trong ngày hôm nay.",
    "boards.iqText":
      "Trung bình 3 lượt test gần nhất của mỗi người, trong 12 tuần qua.",
    "boards.takeIq": "Làm bài kiểm tra IQ",
    "boards.doorsText": "Ai mở được nhiều cửa nhất.",
    "boards.guest":
      "Bạn đang chơi với tư cách khách. Đăng nhập để có tên trên bảng xếp hạng.",
    "boards.hidden": 'Người khác thấy bạn là "Người chơi ẩn danh".',
    "boards.settings": "Đổi cách người khác thấy bạn",
    "boards.hide": "Đổi tên hoặc chuyển sang ẩn danh",
    "boards.mine": "Hạng của bạn",
    "boards.unranked": "Chưa có tên trên bảng này",
  },
});

/**
 * /leaderboards: five boards, 50 a page, the two of stars also per puzzle type;
 * the URL keeps the tab, the type and the page.
 */
export function Leaderboards() {
  const t = useT();
  const locale = useLocale();
  const me = useMe();
  const { query } = useLocation();
  const tab = Object.hasOwn(TABS, query.board ?? "") ? query.board : "week";
  const name = TABS[tab];
  const picked = clientType(query.type ?? "") && query.type;
  // Only the boards of stars have types: the others keep the picked one for the
  // way back.
  const typed = name === "stars-week" || name === "stars-all";
  const type = typed ? picked : undefined;
  const [rank, setRank] = useState<{
    of: string;
    rank: number | null;
    value: number;
  }>();
  // Another board or player: the old rank is not theirs.
  const of = `${name} ${type} ${me?.id}`;
  useEffect(() => {
    if (!me) return;
    let live = true;
    api("GET", `/api/boards/${name}/me${type ? `?type=${type}` : ""}`)
      .then((raw) => {
        if (!live || !isRecord(raw)) return;
        const on = typeof raw.rank === "number";
        const value = typeof raw.value === "number" ? raw.value : 0;
        setRank({ of, rank: on ? Number(raw.rank) : null, value });
      })
      .catch(() => {}); // the board itself says when it cannot load
    return () => {
      live = false;
    };
  }, [of]);
  const mine = rank?.of === of ? rank : undefined;

  return (
    <section class="page-body">
      <TabTitle text={t("boards.title")} />
      <h1 class="page-title">{t("boards.title")}</h1>
      <nav class="segments boards__tabs" aria-label={t("boards.title")}>
        {Object.keys(TABS).map((key) => (
          <a
            key={key}
            class="segments__item"
            href={boardHref(key, picked)}
            aria-current={key === tab ? "true" : undefined}
          >
            {t(`boards.${key}`)}
          </a>
        ))}
      </nav>
      {typed && <Types tab={tab} type={type} />}
      <p class="note">
        {type
          ? t(`boards.${tab}TypeText`, {
              type: clientType(type)?.name[locale] ?? "",
            })
          : t(`boards.${tab}Text`)}
        {name === "iq" && (
          <>
            {" "}
            <a class="boards__take" href="/iq">
              {t("boards.takeIq")}
            </a>
          </>
        )}
      </p>
      <Mine me={me}>
        {mine?.rank === null && (
          <span class="note">{t("boards.unranked")}</span>
        )}
        {mine && mine.rank !== null && (
          <>
            <strong>#{mine.rank}</strong>
            <BoardValue name={name} value={mine.value} />
          </>
        )}
      </Mine>
      <Board
        name={name}
        type={type}
        page={pageOf(query.page)}
        href={(page) => boardHref(tab, picked, page)}
        mine={
          me && mine && mine.rank !== null
            ? {
                rank: mine.rank,
                nickname: me.hidden ? "" : me.nickname,
                avatar: me.hidden ? "" : me.avatar,
                value: mine.value,
              }
            : undefined
        }
      />
      {me && (
        <button
          type="button"
          class="note boards__hide"
          onClick={() => openSettings()}
        >
          {t(me.hidden ? "boards.settings" : "boards.hide")}
        </button>
      )}
    </section>
  );
}

/** Newest first, as on Home. */
const TYPES = Object.entries(clientTypes).reverse();

/** Every type or one of them: its tile, its name in the tooltip. */
function Types({ tab, type }: { tab: string; type?: string }) {
  const t = useT();
  const locale = useLocale();
  const row = useRef<HTMLElement>(null);
  // On a phone the row scrolls sideways: the picked one is in view.
  useLayoutEffect(() => {
    const on = row.current?.querySelector<HTMLElement>("[aria-current]");
    if (!row.current || !on) return;
    const { offsetLeft, offsetWidth } = on;
    row.current.scrollLeft =
      offsetLeft + offsetWidth / 2 - row.current.clientWidth / 2;
  }, [type]);
  return (
    <nav ref={row} class="boards__types" aria-label={t("boards.types")}>
      <a
        class="boards__type boards__type--all"
        href={boardHref(tab)}
        aria-current={type ? undefined : "true"}
      >
        {t("boards.allTypes")}
      </a>
      {TYPES.map(([id, { art: Art, name }]) => (
        <a
          key={id}
          class="boards__type"
          href={boardHref(tab, id)}
          aria-current={id === type ? "true" : undefined}
          aria-label={name[locale]}
          data-tip={name[locale]}
        >
          <Art size={32} />
        </a>
      ))}
    </nav>
  );
}

/** The player's own rank; a guest is asked to sign in for one. */
function Mine({
  me,
  children,
}: {
  me: Me | null;
  children: preact.ComponentChildren;
}) {
  const t = useT();
  if (!me) {
    return (
      <div class="boards__mine">
        <span class="boards__say">{t("boards.guest")}</span>
        <Button size="sm" onClick={openSignIn}>
          {t("signIn.button")}
        </Button>
      </div>
    );
  }
  return (
    <div class="boards__mine">
      <div class="boards__say">
        {t("boards.mine")}
        {me.hidden && <p class="note">{t("boards.hidden")}</p>}
      </div>
      {children}
    </div>
  );
}
