import type { ComponentChildren } from "preact";
import { useRef, useState } from "preact/hooks";
import { addMessages, useT } from "../i18n";
import { useModal } from "../modal";
import { Button } from "../ui/Button";
import { DifficultyChip, TimedChip } from "../ui/Chip";
import { Icon, type IconName } from "../ui/Icon";
import { toast } from "../ui/Toast";
import "./pages.css";

addMessages({
  en: {
    "styleguide.title": "Styleguide",
    "styleguide.replay": "Replay",
    "styleguide.showToast": "Show toast",
    "styleguide.toastText": "Saved. Nice work!",
    "styleguide.openModal": "Open modal",
    "styleguide.modalTitle": "A calm dialog",
    "styleguide.modalText":
      "Tab stays inside, Escape closes it, and focus returns to the opener.",
    "styleguide.stillFrames":
      "With reduced motion, every sample below shows its final still frame.",
    "styleguide.neutrals": "Neutrals",
    "styleguide.accents": "Puzzle accents",
    "styleguide.typeSample": "Little puzzles for a calm mind",
    "styleguide.disabled": "Disabled",
    "styleguide.favorite": "Favorite",
  },
  vi: {
    "styleguide.title": "Hướng dẫn kiểu dáng",
    "styleguide.replay": "Phát lại",
    "styleguide.showToast": "Hiện thông báo",
    "styleguide.toastText": "Đã lưu. Làm tốt lắm!",
    "styleguide.openModal": "Mở hộp thoại",
    "styleguide.modalTitle": "Một hộp thoại êm dịu",
    "styleguide.modalText":
      "Phím Tab ở lại trong hộp, Escape để đóng, và tiêu điểm quay về nút đã mở.",
    "styleguide.stillFrames":
      "Khi giảm chuyển động, mỗi mẫu bên dưới hiện khung hình cuối đứng yên.",
    "styleguide.neutrals": "Màu trung tính",
    "styleguide.accents": "Màu nhấn theo loại câu đố",
    "styleguide.typeSample": "Những câu đố nhỏ cho tâm trí thư thái",
    "styleguide.disabled": "Vô hiệu",
    "styleguide.favorite": "Yêu thích",
  },
});

function Section({
  title,
  children,
}: {
  title: string;
  children: ComponentChildren;
}) {
  return (
    <section class="sg-section">
      <h2 class="sg-h">{title}</h2>
      {children}
    </section>
  );
}

function Swatch({ token }: { token: string }) {
  return (
    <div class="swatch">
      <span class="swatch__chip" style={{ background: `var(--${token})` }} />
      <code class="swatch__name">--{token}</code>
    </div>
  );
}

const HUES = ["coral", "sky", "sun", "mint", "navy"];
const STEPS = ["", "-50", "-100", "-200", "-600"];
const NEUTRALS = ["page", "surface", "line", "line-strong", "muted", "ink"];
const ACCENTS = [
  "trail",
  "sudoku6",
  "balance",
  "gems",
  "blocks",
  "lights",
  "nonogram",
  "maze",
].map((n) => `accent-${n}`);

const SIZES = ["xs", "sm", "base", "lg", "xl", "2xl", "3xl"];
const VI_SAMPLE = "Tiếng Việt: ă â ê ô ơ ư đ, ằ ẫ ệ ổ ự ỳ";
const EN_SAMPLE = "The quick brown fox jumps over the lazy dog";

const ICONS: IconName[] = [
  "star",
  "heart",
  "flame",
  "snowflake",
  "clock",
  "bulb",
  "help",
  "share",
  "back",
  "close",
  "undo",
  "reset",
  "trophy",
  "badge",
  "shuffle",
  "calendar",
  "user",
  "check",
];

function Palette() {
  const t = useT();
  return (
    <Section title={t("styleguide.palette")}>
      <div class="swatches">
        {HUES.flatMap((h) =>
          STEPS.map((s) => <Swatch key={h + s} token={h + s} />),
        )}
      </div>
      <h3 class="sg-sub">{t("styleguide.neutrals")}</h3>
      <div class="swatches">
        {NEUTRALS.map((n) => (
          <Swatch key={n} token={n} />
        ))}
      </div>
      <h3 class="sg-sub">{t("styleguide.accents")}</h3>
      <div class="swatches">
        {ACCENTS.map((n) => (
          <Swatch key={n} token={n} />
        ))}
      </div>
    </Section>
  );
}

function TypeScale() {
  const t = useT();
  return (
    <Section title={t("styleguide.type")}>
      {SIZES.map((s) => (
        <div class="type-row" key={s}>
          <code class="type-row__name">--text-{s}</code>
          <p style={{ fontSize: `var(--text-${s})` }} lang="en">
            {EN_SAMPLE}
          </p>
          <p style={{ fontSize: `var(--text-${s})` }} lang="vi">
            {VI_SAMPLE}
          </p>
        </div>
      ))}
      <p class="type-weights">
        <span style={{ fontWeight: "var(--weight-regular)" }}>400</span>
        <span style={{ fontWeight: "var(--weight-medium)" }}>500</span>
        <span style={{ fontWeight: "var(--weight-semibold)" }}>600</span>
        <span style={{ fontWeight: "var(--weight-bold)" }}>700</span>
      </p>
    </Section>
  );
}

function Buttons() {
  const t = useT();
  const variants = ["primary", "secondary", "ghost"] as const;
  return (
    <Section title={t("styleguide.buttons")}>
      {(["md", "sm"] as const).map((size) => (
        <div class="row" key={size}>
          {variants.map((v) => (
            <Button key={v} variant={v} size={size}>
              {v}
            </Button>
          ))}
          {variants.map((v) => (
            <Button key={`${v}-d`} variant={v} size={size} disabled>
              {t("styleguide.disabled")}
            </Button>
          ))}
          <Button variant="primary" size={size} icon="check">
            icon
          </Button>
          <Button variant="icon" size={size} icon="heart" label="heart" />
          <Button
            variant="icon"
            size={size}
            icon="heart"
            label="heart"
            disabled
          />
        </div>
      ))}
    </Section>
  );
}

function Icons() {
  const t = useT();
  return (
    <Section title={t("styleguide.icons")}>
      <div class="icons">
        {ICONS.map((n) => (
          <div class="icon-cell" key={n}>
            <Icon name={n} />
            <code>{n}</code>
          </div>
        ))}
        <div class="icon-cell">
          <Icon name="heart" filled title={t("styleguide.favorite")} />
          <code>heart filled</code>
        </div>
      </div>
    </Section>
  );
}

function Chips() {
  const t = useT();
  return (
    <Section title={t("styleguide.chips")}>
      <div class="row">
        <DifficultyChip difficulty="easy" />
        <DifficultyChip difficulty="medium" />
        <DifficultyChip difficulty="hard" />
        <TimedChip />
        <TimedChip seconds={90} />
      </div>
    </Section>
  );
}

function ToastSection() {
  const t = useT();
  return (
    <Section title={t("styleguide.toast")}>
      <Button
        variant="secondary"
        onClick={() => toast(t("styleguide.toastText"))}
      >
        {t("styleguide.showToast")}
      </Button>
    </Section>
  );
}

function Dialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  useModal(ref, onClose);
  return (
    <div class="backdrop">
      <button
        type="button"
        class="backdrop__bg"
        tabIndex={-1}
        aria-hidden="true"
        onClick={onClose}
      />
      <div
        ref={ref}
        class="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sg-dialog-title"
        tabIndex={-1}
      >
        <h2 id="sg-dialog-title" class="dialog__title">
          {t("styleguide.modalTitle")}
        </h2>
        <p>{t("styleguide.modalText")}</p>
        <div class="row">
          <Button variant="secondary" size="sm">
            {t("common.hint")}
          </Button>
          <Button size="sm" onClick={onClose}>
            {t("common.close")}
          </Button>
        </div>
      </div>
    </div>
  );
}

function ModalSection() {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <Section title={t("styleguide.modal")}>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        {t("styleguide.openModal")}
      </Button>
      {open && <Dialog onClose={() => setOpen(false)} />}
    </Section>
  );
}

/** One replayable sample: bumping the key remounts it, which restarts its animation. */
function Sample({
  name,
  children,
}: {
  name: string;
  children: (run: number) => ComponentChildren;
}) {
  const t = useT();
  const [run, setRun] = useState(0);
  return (
    <div class="sample">
      <div class="sample__stage" key={run}>
        {children(run)}
      </div>
      <code>{name}</code>
      <Button variant="secondary" size="sm" onClick={() => setRun(run + 1)}>
        {t("styleguide.replay")}
      </Button>
    </div>
  );
}

const PARTICLES = [
  [-36, -36],
  [0, -48],
  [36, -36],
  [-44, 0],
  [44, 0],
  [-24, 28],
  [24, 28],
];

function Motion() {
  const t = useT();
  return (
    <Section title={t("styleguide.motion")}>
      <p class="note">{t("styleguide.stillFrames")}</p>
      <div class="samples">
        <Sample name="pop">{() => <span class="dot anim-pop" />}</Sample>
        <Sample name="fade-up">
          {() => <span class="dot anim-fade-up" />}
        </Sample>
        <Sample name="draw">
          {() => (
            <svg viewBox="0 0 48 48" width="56" height="56" aria-hidden="true">
              <path
                class="anim-draw draw-path"
                d="M8 26l10 10 22-22"
                pathLength="1"
              />
            </svg>
          )}
        </Sample>
        <Sample name="shake">{() => <span class="dot anim-shake" />}</Sample>
        <Sample name="burst">
          {() => (
            <span class="burst">
              {PARTICLES.map(([x, y]) => (
                <span
                  key={`${x},${y}`}
                  class="burst__p anim-burst"
                  style={{ "--burst-x": `${x}px`, "--burst-y": `${y}px` }}
                />
              ))}
            </span>
          )}
        </Sample>
      </div>
    </Section>
  );
}

const THEMES = ["default", "mint", "peach", "lilac"];
const CELLS = Array.from({ length: 16 }, (_, i) => i);

function cellClass(i: number): string {
  if (i === 5 || i === 6 || i === 10) return "bcell bcell--path";
  if (i === 0) return "bcell bcell--clue";
  if (i === 15) return "bcell bcell--wall";
  if (i === 3) return "bcell bcell--error";
  if (i === 8) return "bcell bcell--f1";
  if (i === 9) return "bcell bcell--f2";
  if (i === 12) return "bcell bcell--f3";
  if (i === 13) return "bcell bcell--f4";
  return (i + Math.floor(i / 4)) % 2 ? "bcell bcell--alt" : "bcell";
}

function BoardThemes() {
  const t = useT();
  return (
    <Section title={t("styleguide.boardThemes")}>
      <div class="themes">
        {THEMES.map((name) => (
          <div class="theme" key={name}>
            <div
              class="bgrid"
              data-board-theme={name === "default" ? undefined : name}
            >
              {CELLS.map((i) => (
                <span key={i} class={cellClass(i)} />
              ))}
            </div>
            <code>{name}</code>
          </div>
        ))}
      </div>
    </Section>
  );
}

export function Styleguide() {
  const t = useT();
  return (
    <div class="page-body styleguide">
      <h1 class="page-title">{t("styleguide.title")}</h1>
      <Palette />
      <TypeScale />
      <Buttons />
      <Icons />
      <Chips />
      <ToastSection />
      <ModalSection />
      <Motion />
      <BoardThemes />
    </div>
  );
}
