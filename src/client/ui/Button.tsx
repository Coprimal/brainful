import type { ButtonHTMLAttributes, ComponentChildren } from "preact";
import { Icon, type IconName } from "./Icon";
import "./ui.css";

type Native = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "size" | "icon">;

type TextButton = Native & {
  variant?: "primary" | "secondary" | "ghost";
  size?: "sm" | "md";
  icon?: IconName;
  children?: ComponentChildren;
};

type IconButton = Native & {
  variant: "icon";
  size?: "sm" | "md";
  icon: IconName;
  /** Required: becomes the aria-label of an icon-only button. */
  label: string;
  children?: never;
};

export type ButtonProps = TextButton | IconButton;

export function Button(props: ButtonProps) {
  const { variant = "primary", size = "md", icon, class: cls, ...rest } = props;
  const label = "label" in props ? props.label : undefined;
  delete (rest as { label?: string }).label;
  const iconOnly = variant === "icon";
  const className = `btn btn--${variant} btn--${size}${cls ? ` ${cls}` : ""}`;
  return (
    <button
      type="button"
      {...rest}
      class={className}
      aria-label={iconOnly ? label : rest["aria-label"]}
    >
      {icon && <Icon name={icon} size={size === "sm" ? 18 : 20} />}
      {iconOnly ? null : props.children}
    </button>
  );
}
