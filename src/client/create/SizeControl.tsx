import { useT } from "../i18n";
import { Button } from "../ui/Button";
import "./create.css";
import "./strings.ts";

/** The board's width and height, one cell at a time, for any editor. */
export function SizeControl({
  w,
  h,
  min,
  maxW,
  maxH,
  disabled,
  onChange,
}: {
  w: number;
  h: number;
  /** The least of both sides. */
  min: number;
  maxW: number;
  maxH: number;
  disabled: boolean;
  onChange(w: number, h: number): void;
}) {
  const t = useT();
  const side = (
    name: "width" | "height",
    value: number,
    max: number,
    to: (value: number) => void,
  ) => (
    <div class="size__side">
      <span aria-hidden="true">{t(`size.${name}`)}</span>
      <Button
        variant="icon"
        icon="minus"
        label={t(`size.${name}Less`)}
        data-tip={t(`size.${name}Less`)}
        disabled={disabled || value <= min}
        onClick={() => to(value - 1)}
      />
      {/* Read out when it changes, with its name */}
      <output class="size__value">
        <span class="sr-only">{`${t(`size.${name}`)} `}</span>
        {value}
      </output>
      <Button
        variant="icon"
        icon="plus"
        label={t(`size.${name}More`)}
        data-tip={t(`size.${name}More`)}
        disabled={disabled || value >= max}
        onClick={() => to(value + 1)}
      />
    </div>
  );
  return (
    <div class="size">
      {side("width", w, maxW, (to) => onChange(to, h))}
      {side("height", h, maxH, (to) => onChange(w, to))}
    </div>
  );
}
