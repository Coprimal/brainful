import { useT } from "../i18n";
import { Icon } from "../ui/Icon";
import "./strings";
import { formatClock } from "./Timer";

// Eight particles, each flying out along its own direction.
const PARTICLES = [
  [0, -56],
  [40, -40],
  [56, 0],
  [40, 40],
  [0, 56],
  [-40, 40],
  [-56, 0],
  [-40, -40],
] as const;

export function Celebrate({ seconds }: { seconds: number }) {
  const t = useT();
  return (
    <section class="card celebrate anim-pop" aria-live="polite">
      <div class="celebrate__burst" aria-hidden="true">
        <Icon name="trophy" size={40} />
        {PARTICLES.map(([x, y], i) => (
          <span
            key={i}
            class={`celebrate__dot celebrate__dot--${i % 4} anim-burst`}
            style={`--burst-x:${x}px;--burst-y:${y}px`}
          />
        ))}
      </div>
      <h2 class="card__title">
        {t("level.solvedIn", { time: formatClock(seconds) })}
      </h2>
      <a class="btn btn--primary" href="/">
        {t("nav.home")}
      </a>
    </section>
  );
}
