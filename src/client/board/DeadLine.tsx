import { Icon } from "../ui/Icon";
import "./room.css";

/**
 * Under a board: says that it can't be won any more, from now on. Its place is
 * always there. The board's wrapper takes `data-lost`, which the walker shows.
 */
export function DeadLine({ text }: { text: string | null }) {
  return (
    <p class="room__dead" role="status">
      {text !== null && (
        <span>
          <Icon name="close" size={14} />
          {text}
        </span>
      )}
    </p>
  );
}
