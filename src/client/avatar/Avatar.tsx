import { readAvatar } from "../../core/avatar.ts";
import { ANIMAL_HEADS, Mask } from "./animals";
import "./avatar.css";

// A player's avatar: an animal's head on a round background. An empty or
// unknown id (anonymous, or not known here) shows a mask. Decorative: the
// player's name always stands next to it.

export function Avatar({ id, size = 28 }: { id: string; size?: number }) {
  const avatar = readAvatar(id);
  const Head = avatar ? ANIMAL_HEADS[avatar.animal] : Mask;
  return (
    <svg
      class={`avatar avatar--${avatar?.color ?? "none"}`}
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="24" cy="24" r="24" class="avatar-bg" />
      <Head />
    </svg>
  );
}
