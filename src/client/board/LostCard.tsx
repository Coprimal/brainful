import { useT } from "../i18n";
import { Button } from "../ui/Button";
import "./lost.css";

/** A lost play: over the board, so its parent has to be positioned. */
export function LostCard({
  title,
  onAgain,
}: {
  title: string;
  onAgain: () => void;
}) {
  const t = useT();
  return (
    <div class="lost">
      <section class="card lost__card anim-pop" role="alert">
        <h2 class="card__title">{title}</h2>
        <Button icon="reset" onClick={onAgain}>
          {t("level.playAgain")}
        </Button>
      </section>
    </div>
  );
}
