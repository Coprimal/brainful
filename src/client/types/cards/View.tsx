import { useEffect, useRef, useState } from "preact/hooks";
import { markKeys, useBoardKeys } from "../../board/keys";
import { addMessages, useLocale, useT } from "../../i18n";
import { Icon } from "../../ui/Icon";
import { toast } from "../../ui/Toast";
import type { ViewProps } from "../registry";
import {
  brokenRules,
  type CardsData,
  COLS,
  cross,
  type Marks,
  nextHint,
  PICKED,
  pickOf,
  reviewMarks,
  startOf,
  submissionOf,
  tap,
} from "./logic.ts";
import { Cross, Face } from "./Shapes.tsx";
import { cardName, placeName, sentence } from "./words.ts";
import "./view.css";

addMessages({
  en: {
    "cards.board":
      "Four Cards board. Arrow keys go through the cards, Enter picks, X crosses out; Backspace undoes.",
    "cards.rules": "Rules",
    "cards.card": "Card {n}, {what}",
    "cards.pick": "picked",
    "cards.out": "crossed out",
    "cards.places": "Picked: {list}.",
    "cards.none": "none",
    "cards.broken": "Not kept: {list}",
    "cards.full": "Four cards are picked. Take one back first.",
    "cards.back": "Card {n} is not one of the four, so the hint took it back.",
    "cards.clear": "Card {n} is one of the four, so the hint took its ✕ away.",
  },
  vi: {
    "cards.board":
      "Bàn Bốn lá bài. Phím mũi tên để chuyển giữa các lá, Enter để chọn, X để gạch bỏ; Backspace để hoàn tác.",
    "cards.rules": "Các luật",
    "cards.card": "Lá số {n}, {what}",
    "cards.pick": "đã chọn",
    "cards.out": "đã gạch bỏ",
    "cards.places": "Đã chọn: {list}.",
    "cards.none": "chưa có lá nào",
    "cards.broken": "Chưa đúng: {list}",
    "cards.full": "Đã chọn đủ bốn lá. Hãy bỏ bớt một lá trước.",
    "cards.back": "Lá {n} không thuộc bốn lá cần tìm, nên gợi ý đã bỏ chọn.",
    "cards.clear": "Lá {n} thuộc bốn lá cần tìm, nên gợi ý đã xoá dấu ✕.",
  },
});

const PLACES = [1, 2, 3, 4] as const;

export default function CardsView(props: ViewProps) {
  const { level, mode, onSubmit, resetKey, undoKey, onCanUndo, hintKey } =
    props;
  const d = level.data as CardsData;
  const t = useT();
  const locale = useLocale();
  const review = mode === "review";
  const [marks, setMarks] = useState<Marks>(() =>
    review ? reviewMarks(d, props.submission) : startOf(d),
  );
  const marksRef = useRef(marks);
  /** The boards before each step, for undo. */
  const [past, setPast] = useState<readonly Marks[]>([]);
  const pastRef = useRef(past);
  const [solved, setSolved] = useState(false);
  const [hinted, setHinted] = useState(0);

  const over = () => review || submissionOf(d, marksRef.current) !== null;

  const show = (next: Marks) => {
    marksRef.current = next;
    setMarks(next);
    setHinted(0);
  };
  const remember = (next: readonly Marks[]) => {
    pastRef.current = next;
    setPast(next);
  };

  /** Shows a step that Undo takes back; hands the board in once every rule is
   * kept. */
  const apply = (next: Marks) => {
    remember([...pastRef.current, marksRef.current]);
    show(next);
    const done = submissionOf(d, next);
    if (done && onSubmit(done).ok) setSolved(true);
  };
  const press = (n: number) => {
    if (over()) return;
    const next = tap(marksRef.current, n);
    if (next === "full") toast(t("cards.full"));
    else apply(next);
  };
  const undo = () => {
    const last = pastRef.current.at(-1);
    if (over() || !last) return;
    remember(pastRef.current.slice(0, -1));
    show(last);
  };

  // Review shows the finished board, with no input.
  useEffect(() => {
    if (review) show(reviewMarks(d, props.submission));
  }, [review, d, props.submission]);

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    show(startOf(d));
    remember([]);
    setSolved(false);
  }, [resetKey]);

  const firstUndo = useRef(true);
  useEffect(() => {
    if (firstUndo.current) {
      firstUndo.current = false;
      return;
    }
    undo();
  }, [undoKey]);

  // Each Hint press takes one mistake back, or picks one card.
  const lastHint = useRef(hintKey);
  useEffect(() => {
    if (hintKey === lastHint.current) return;
    lastHint.current = hintKey;
    if (over()) return;
    const hint = nextHint(d, marksRef.current);
    if (!hint) return;
    apply(hint.marks);
    setHinted(hint.n);
    if (hint.kind !== "pick")
      toast(t(`cards.${hint.kind}`, { n: String(hint.n) }));
  }, [hintKey]);

  useEffect(() => {
    onCanUndo(!review && past.length > 0);
  }, [past, review, onCanUndo]);

  const numberAt = (x: number, y: number) => y * COLS + x + 1;
  const keys = useBoardKeys({
    cols: COLS,
    rows: d.cards.length / COLS,
    label: (x, y) => {
      const n = numberAt(x, y);
      const card = d.cards[n - 1];
      if (!card) return "";
      const now = marks[n - 1];
      const what = cardName(card.c, card.s, locale);
      return [
        t("cards.card", { n: String(n), what }),
        ...(now ? [t(`cards.${now}`)] : []),
      ].join(", ");
    },
    onUndo: undo,
  });
  const onKeyDown = (e: KeyboardEvent) => {
    markKeys(e.currentTarget as Element | null, e.key);
    // Enter and Space click the card that has the focus by themselves.
    if (e.key === "Enter" || e.key === " ") {
      if (e.repeat) e.preventDefault();
      return;
    }
    if (e.key.toLowerCase() === "x" && !e.altKey && !e.ctrlKey && !e.metaKey) {
      const at = e.target instanceof HTMLElement ? e.target.dataset : {};
      e.preventDefault();
      if (!e.repeat && !over())
        apply(cross(marksRef.current, numberAt(Number(at.x), Number(at.y))));
      return;
    }
    keys.onKeyDown(e);
  };

  const pick = pickOf(marks);
  const broken = review ? [] : brokenRules(d, marks);
  const kept = pick.length === PICKED && broken.length === 0;

  return (
    <div class={solved ? "fourcards is-solved" : "fourcards"}>
      <ul class="fourcards__rules" aria-label={t("cards.rules")}>
        {d.rules.map((rule, i) => {
          const wrong = broken.includes(i);
          return (
            <li
              key={i}
              class={wrong ? "is-broken" : kept ? "is-kept" : undefined}
            >
              <span class="fourcards__sign" aria-hidden="true">
                {(wrong || kept) && (
                  <Icon name={wrong ? "close" : "check"} size={14} />
                )}
              </span>
              {sentence(rule, locale)}
            </li>
          );
        })}
      </ul>
      <div
        class="fourcards__cards"
        role="application"
        aria-label={t("cards.board")}
        onKeyDown={onKeyDown}
      >
        {d.cards.map((card, i) => {
          const n = i + 1;
          const now = marks[i];
          let cls = "fourcards__card";
          if (now === "pick") cls += " is-pick";
          if (now === "out") cls += " is-out";
          if (n === hinted) cls += " is-hinted";
          return (
            <button
              key={n}
              type="button"
              class={cls}
              disabled={review}
              {...keys.cellProps(i % COLS, Math.floor(i / COLS))}
              onClick={(e) => {
                e.currentTarget.focus({ preventScroll: true });
                press(n);
              }}
            >
              <Face n={n} card={card} />
              {now === "out" && <Cross />}
            </button>
          );
        })}
      </div>
      <ol class="fourcards__places" aria-hidden="true">
        {PLACES.map((i) => {
          const n = pick[i - 1];
          const card = n ? d.cards[n - 1] : undefined;
          return (
            <li key={i} style={{ "--i": String(i - 1) }}>
              <span
                class={card ? "fourcards__place is-full" : "fourcards__place"}
              >
                {n && card && (
                  <span key={n} class="fourcards__put">
                    <Face n={n} card={card} />
                  </span>
                )}
              </span>
              <span class="fourcards__nth">{placeName(i, locale)}</span>
            </li>
          );
        })}
      </ol>
      <span class="sr-only" aria-live="polite">
        {t("cards.places", { list: pick.join(", ") || t("cards.none") })}
        {broken.length > 0 &&
          ` ${t("cards.broken", {
            list: d.rules
              .filter((_, i) => broken.includes(i))
              .map((rule) => sentence(rule, locale))
              .join(" "),
          })}`}
      </span>
    </div>
  );
}
