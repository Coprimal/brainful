import type { ComponentChildren } from "preact";
import { useId } from "preact/hooks";
import "./create.css";

/** What a press on the board does, one of a few, for any editor. */
export function Modes<Mode extends string>({
  label,
  modes,
  value,
  disabled,
  onChange,
}: {
  /** For screen readers: what is chosen here. */
  label: string;
  modes: { id: Mode; name: ComponentChildren }[];
  value: Mode;
  disabled: boolean;
  onChange(mode: Mode): void;
}) {
  const group = useId();
  return (
    <fieldset class="modes" disabled={disabled}>
      <legend class="sr-only">{label}</legend>
      {modes.map(({ id, name }) => (
        <label key={id} class="modes__item">
          <input
            type="radio"
            class="sr-only"
            name={group}
            checked={id === value}
            onChange={() => onChange(id)}
          />
          {name}
        </label>
      ))}
    </fieldset>
  );
}
