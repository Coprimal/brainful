import { addMessages, useT } from "../i18n";
import { Icon } from "../ui/Icon";
import "./board.css";

// A row of digit keys 1..n and an erase key, under a board. Plain buttons: a
// tap or a click enters, and keyboard digits are read by the view through
// padKey (pad.ts) on its own key root, so they work while a cell has focus.
// The pad never takes the board's selection away: a key press keeps it.

addMessages({
  en: {
    "pad.label": "Number pad",
    "pad.digit": "Enter {n}",
    "pad.erase": "Erase",
  },
  vi: {
    "pad.label": "Bàn phím số",
    "pad.digit": "Điền {n}",
    "pad.erase": "Xoá",
  },
});

type Props = {
  /** Digits 1..n. */
  n: number;
  onDigit(d: number): void;
  onErase(): void;
};

// A press keeps the focus where it is (the board's cell), so the arrows and
// keyboard digits go on working after a tap on the pad.
const keepFocus = (e: MouseEvent) => e.preventDefault();

export function NumberPad({ n, onDigit, onErase }: Props) {
  const t = useT();
  const digits = Array.from({ length: n }, (_, i) => i + 1);
  return (
    <fieldset
      class="bf-pad"
      aria-label={t("pad.label")}
      style={{ "--keys": String(n + 1) }}
    >
      {digits.map((d) => (
        <button
          key={d}
          type="button"
          class="bf-pad__key"
          aria-label={t("pad.digit", { n: String(d) })}
          onMouseDown={keepFocus}
          onClick={() => onDigit(d)}
        >
          {d}
        </button>
      ))}
      <button
        type="button"
        class="bf-pad__key bf-pad__key--erase"
        aria-label={t("pad.erase")}
        onMouseDown={keepFocus}
        onClick={onErase}
      >
        <Icon name="erase" size={18} />
      </button>
    </fieldset>
  );
}
