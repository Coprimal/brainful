import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { ANIMALS, COLORS } from "../../core/avatar.ts";
import { badges } from "../../core/economy/badges.ts";
import { BASE, cellBox, type Dir, UNIT } from "../../core/iso.ts";
import { Avatar } from "../avatar/Avatar";
import { Medal, MedalColors } from "../badges/Medal";
import { SHAPES } from "../badges/shapes";
import { celebrate } from "../badges/unlock.ts";
import { Grid } from "../board/Grid";
import { IsoBoard } from "../board/IsoBoard";
import type { IsoItem } from "../board/IsoPicture";
import { type PathCell, PathLayer } from "../board/PathLayer";
import type { RegionMap } from "../board/Regions";
import { DELTA } from "../board/steps";
import { addMessages, useLocale, useT } from "../i18n";
import { ResultCard } from "../iq/Result";
import type { Done } from "../iq/state.ts";
import { Celebrate } from "../level/Celebrate";
import { ReviewBadge, ShellTopBar, TimeUpCard } from "../level/LevelShell";
import { Timer } from "../level/Timer";
import { useModal } from "../modal";
import { clientTypes } from "../types/registry";
import { Button } from "../ui/Button";
import { DifficultyChip, LevelNo, ThreeDChip, TimedChip } from "../ui/Chip";
import { ICON_NAMES, Icon } from "../ui/Icon";
import { TabTitle } from "../ui/TabTitle";
import { toast } from "../ui/Toast";
import { DioramaSpecimen } from "./DioramaSpecimen";
import { ForcesSpecimen } from "./ForcesSpecimen";
import "../home/home.css"; // .aside
import "./pages.css";

addMessages({
  en: {
    "styleguide.title": "Styleguide",
    "styleguide.contents": "Contents",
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
    "styleguide.regions": "Grid with regions",
    "styleguide.path": "Path layer",
    "styleguide.shellBar": "Shell top bar",
    "styleguide.hints": "In-board hint",
    "styleguide.cards": "Time's up, celebrate, review",
    "styleguide.sampleTitle": "Sample board",
    "styleguide.typeArt": "Type art (56, 48, 24 px)",
    "styleguide.badges": "Badges",
    "styleguide.party": "Unlock {n}",
    "styleguide.avatars": "Avatars",
    "styleguide.avatarColors": "The six colors",
    "styleguide.avatarMask": "Anonymous mask",
    "styleguide.iso": "3D board",
    "styleguide.forces": "Forces",
    "styleguide.dioramas": "Dioramas",
    "styleguide.iq": "IQ test result",
  },
  vi: {
    "styleguide.title": "Hướng dẫn kiểu dáng",
    "styleguide.contents": "Mục lục",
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
    "styleguide.regions": "Lưới có vùng",
    "styleguide.path": "Lớp đường đi",
    "styleguide.shellBar": "Thanh trên của màn chơi",
    "styleguide.hints": "Gợi ý trên bàn chơi",
    "styleguide.cards": "Hết giờ, chúc mừng, xem lại",
    "styleguide.sampleTitle": "Bàn chơi mẫu",
    "styleguide.typeArt": "Hình của từng loại (56, 48, 24 px)",
    "styleguide.badges": "Huy hiệu",
    "styleguide.party": "Mở khóa {n}",
    "styleguide.avatars": "Ảnh đại diện",
    "styleguide.avatarColors": "Sáu màu nền",
    "styleguide.avatarMask": "Mặt nạ ẩn danh",
    "styleguide.iso": "Bàn chơi 3D",
    "styleguide.forces": "Các lực",
    "styleguide.dioramas": "Các mô hình",
    "styleguide.iq": "Kết quả bài kiểm tra IQ",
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
// Accent-only hues: no light steps.
const ACCENT_HUES = [
  ...["violet", "teal", "orange", "plum"].flatMap((h) => [h, `${h}-600`]),
  "lime",
  "lime-600",
  "berry",
  "forest",
  "cocoa",
  "sand",
  "slate",
  "wine",
  "ultra",
  "cobalt",
  "fuchsia",
  "leaf",
  "grape",
  "olive",
  "lilac",
  "scarlet",
  "aqua",
  "bronze",
  "pine",
  "purple",
  "pink",
  "fig",
  "spring",
  "violetred",
  "rose",
  "iris",
  "orchid",
  "cyan",
  "ochre",
  "periwinkle",
  "royal",
];
const NEUTRALS = [
  "page",
  "surface",
  "subtle",
  "line",
  "line-strong",
  "muted",
  "ink",
  "ring",
];
const ACCENTS = Object.keys(clientTypes).map((n) => `accent-${n}`);

const SIZES = ["xs", "sm", "base", "lg", "xl", "2xl", "3xl"];
const VI_SAMPLE = "Tiếng Việt: ă â ê ô ơ ư đ, ằ ẫ ệ ổ ự ỳ";
const EN_SAMPLE = "The quick brown fox jumps over the lazy dog";

function Palette() {
  const t = useT();
  return (
    <Section title={t("styleguide.palette")}>
      <div class="swatches">
        {HUES.flatMap((h) =>
          STEPS.map((s) => <Swatch key={h + s} token={h + s} />),
        )}
        {ACCENT_HUES.map((h) => (
          <Swatch key={h} token={h} />
        ))}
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
  const variants = ["primary", "secondary", "ghost", "danger"] as const;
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
  const locale = useLocale();
  return (
    <Section title={t("styleguide.icons")}>
      <div class="icons">
        {ICON_NAMES.map((n) => (
          <div class="icon-cell" key={n}>
            <Icon name={n} size={20} />
            <code>{n}</code>
          </div>
        ))}
        <div class="icon-cell">
          <Icon name="heart" filled title={t("styleguide.favorite")} />
          <code>heart filled</code>
        </div>
      </div>
      <h3 class="sg-sub">{t("styleguide.typeArt")}</h3>
      <div class="row">
        {Object.entries(clientTypes).map(([key, type]) => (
          <div class="sg-art" key={key}>
            <type.art size={56} />
            <type.art size={48} />
            <type.art size={24} />
            <code>{type.name[locale]}</code>
          </div>
        ))}
      </div>
    </Section>
  );
}

function BadgePictures() {
  const t = useT();
  const samples = badges(Object.keys(clientTypes));
  return (
    <Section title={t("styleguide.badges")}>
      <MedalColors />
      <div class="row">
        {[1, 5].map((n) => (
          <Button
            key={n}
            variant="secondary"
            size="sm"
            onClick={() => celebrate(samples.slice(4, 4 + n))}
          >
            {t("styleguide.party", { n: String(n) })}
          </Button>
        ))}
      </div>
      <div class="badges sg-badges">
        {[
          ...Object.values(SHAPES),
          ...Object.values(clientTypes).map((type) => type.medal),
        ].map((shape, i, all) => (
          // The last few half way, as a player sees them.
          <Medal
            key={i}
            shape={shape}
            share={i < all.length - 4 ? 1 : (i - all.length + 4) / 4}
            number={i % 3 === 0 ? undefined : i * 10}
          />
        ))}
      </div>
    </Section>
  );
}

const AVATAR_SIZES = [28, 40, 96];

function Avatars() {
  const t = useT();
  return (
    <Section title={t("styleguide.avatars")}>
      <div class="row">
        {ANIMALS.map((animal, i) => (
          <div class="sg-art" key={animal}>
            {AVATAR_SIZES.map((size) => (
              <Avatar
                key={size}
                id={`${animal}-${COLORS[i % COLORS.length]}`}
                size={size}
              />
            ))}
            <code>{animal}</code>
          </div>
        ))}
      </div>
      <h3 class="sg-sub">{t("styleguide.avatarColors")}</h3>
      <div class="icons">
        {COLORS.map((color) => (
          <div class="icon-cell" key={color}>
            <Avatar id={`fox-${color}`} size={40} />
            <code>fox-{color}</code>
          </div>
        ))}
      </div>
      <h3 class="sg-sub">{t("styleguide.avatarMask")}</h3>
      <div class="row">
        <div class="sg-art">
          {AVATAR_SIZES.map((size) => (
            <Avatar key={size} id="" size={size} />
          ))}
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
        <LevelNo no={12} />
        <DifficultyChip difficulty="easy" />
        <DifficultyChip difficulty="medium" />
        <DifficultyChip difficulty="hard" />
        <ThreeDChip />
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
  const close = useModal(ref, onClose);
  return (
    <div class="backdrop">
      <button
        type="button"
        class="backdrop__bg"
        tabIndex={-1}
        aria-hidden="true"
        onClick={close}
      />
      <div
        ref={ref}
        class="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sg-dialog-title"
        tabIndex={-1}
      >
        <div class="dialog__header">
          <h2 id="sg-dialog-title" class="dialog__title">
            {t("styleguide.modalTitle")}
          </h2>
          <button
            type="button"
            class="dialog__close"
            aria-label={t("common.close")}
            onClick={close}
          >
            <Icon name="close" size={16} />
          </button>
        </div>
        <div class="dialog__body">
          <p>{t("styleguide.modalText")}</p>
        </div>
        <div class="dialog__footer">
          <Button variant="secondary" size="sm">
            {t("common.hint")}
          </Button>
          <Button size="sm" onClick={close}>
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

const REGIONS: RegionMap = [
  [0, 0, 1, 1],
  [0, 0, 1, 1],
  [2, 2, 3, 3],
  [2, 2, 3, 3],
];

/** A snake over a 5x5 Trail-like board; the numbered discs sit on it. */
const TRAIL: PathCell[] = [
  [0, 0],
  [1, 0],
  [2, 0],
  [3, 0],
  [4, 0],
  [4, 1],
  [3, 1],
  [2, 1],
  [1, 1],
  [0, 1],
  [0, 2],
  [1, 2],
  [2, 2],
];
const DISCS: Record<string, number> = {
  "0,0": 1,
  "4,0": 2,
  "0,1": 3,
  "2,2": 4,
};

function disc(x: number, y: number) {
  const n = DISCS[`${x},${y}`];
  if (n === undefined) return null;
  return (
    <g>
      <circle
        cx={0.5}
        cy={0.5}
        r={0.29}
        style={{
          fill: "var(--board-clue-bg)",
          stroke: "var(--board-clue-ink)",
        }}
        stroke-width={0.04}
      />
      <text
        x={0.5}
        y={0.5}
        text-anchor="middle"
        dominant-baseline="central"
        font-size={0.3}
        font-weight={700}
        style={{ fill: "var(--board-clue-ink)" }}
      >
        {n}
      </text>
    </g>
  );
}

function TrailBoard({ cells = TRAIL }: { cells?: PathCell[] }) {
  return (
    <Grid w={5} h={5} renderCell={disc} label="Trail">
      <PathLayer cells={cells} animate={false} total={25} />
    </Grid>
  );
}

function RegionsSection() {
  const t = useT();
  return (
    <Section title={t("styleguide.regions")}>
      <div class="sg-board">
        <Grid w={4} h={4} regions={REGIONS} label={t("styleguide.regions")} />
      </div>
    </Section>
  );
}

/** Mounts with a short path, then grows it, so the new segments animate. */
function GrowingTrail() {
  const [full, setFull] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setFull(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <Grid w={5} h={5} renderCell={disc} label="Trail">
      <PathLayer cells={full ? TRAIL : TRAIL.slice(0, 3)} total={25} />
    </Grid>
  );
}

/** Remounts its children on each replay (key), never layout animation. */
function Replayable({ children }: { children: ComponentChildren }) {
  const t = useT();
  const [run, setRun] = useState(0);
  return (
    <div class="sg-replay">
      <div key={run}>{children}</div>
      <Button variant="secondary" size="sm" onClick={() => setRun(run + 1)}>
        {t("styleguide.replay")}
      </Button>
    </div>
  );
}

function PathSection() {
  const t = useT();
  return (
    <Section title={t("styleguide.path")}>
      <Replayable>
        <div class="sg-board">
          <GrowingTrail />
        </div>
      </Replayable>
    </Section>
  );
}

function ShellBarSection() {
  const t = useT();
  const noop = () => {};
  return (
    <Section title={t("styleguide.shellBar")}>
      <ShellTopBar
        typeName="Trail"
        art={clientTypes.trail.art}
        no={2}
        difficulty="medium"
        timer={<Timer seconds={60} limit={180} />}
        onHeart={noop}
        onHelp={noop}
        onShare={noop}
        onFeedback={noop}
      />
      <div class="row">
        <Timer seconds={175} limit={180} />
      </div>
    </Section>
  );
}

/** Hint draws the next cell on the board and pulses it once (like trail). */
function HintsDemo() {
  const t = useT();
  const [n, setN] = useState(3);
  const head = TRAIL[n - 1] as PathCell;
  return (
    <Section title={t("styleguide.hints")}>
      <div class="sg-stack">
        <div class="sg-board">
          <Grid w={5} h={5} renderCell={disc} label="Trail">
            <PathLayer cells={TRAIL.slice(0, n)} total={25} />
            {n > 3 && (
              <circle
                key={n}
                class="sg-hint"
                cx={head[0] + 0.5}
                cy={head[1] + 0.5}
                r={0.42}
              />
            )}
          </Grid>
        </div>
        <Button
          variant="secondary"
          icon="bulb"
          onClick={() => setN(n >= TRAIL.length ? 3 : n + 1)}
        >
          {t("common.hint")}
        </Button>
      </div>
    </Section>
  );
}

function CardsSection() {
  const t = useT();
  return (
    <Section title={t("styleguide.cards")}>
      <div class="sg-stack">
        <Replayable>
          <TimeUpCard onPlayAgain={() => {}} onMoreTime={() => {}} />
        </Replayable>
        <Replayable>
          <Celebrate
            seconds={95}
            difficulty="medium"
            earned={{ base: 2, noHint: 1, daily: 3, trio: 0, streak: 0 }}
            next="t-m01"
            onPlayAgain={() => {}}
            onShare={() => {}}
          />
        </Replayable>
        <div class="row">
          <ReviewBadge />
        </div>
      </div>
    </Section>
  );
}

const GROUND = ["333210", "322210", "210000", "100000", "000020", "000000"];
const CRATE = "color-mix(in oklab, var(--board-sym-a) 62%, var(--board-cell))";

const heightAt = (x: number, y: number) => Number(GROUND[y]?.[x]);

/** Blocks, two crates, a see-through block and a walker that steps. */
function isoItems(x: number, y: number): IsoItem[] {
  const crates = [
    [3, 3],
    [1, 4],
  ];
  const isCrate = crates.some(([cx, cy]) => cx === x && cy === y);
  const z = heightAt(x, y) + (isCrate ? 1 : 0);
  const r = UNIT * 0.27;
  return [
    ...GROUND.flatMap((row, gy) =>
      [...row].map((height, gx) => ({
        id: `${gx},${gy}`,
        box: cellBox(gx, gy, -BASE, Number(height)),
        color: height === "0" ? "var(--board-fill-2)" : "var(--board-clue-bg)",
      })),
    ),
    ...crates.map(([cx = 0, cy = 0]) => ({
      id: `crate ${cx}`,
      box: cellBox(cx, cy, 0, 1, 0.05),
      color: CRATE,
    })),
    {
      id: "water",
      box: cellBox(4, 2, 0, 1),
      color: "var(--board-same)",
      opacity: 0.6,
      ghost: true,
    },
    {
      id: "walker",
      box: cellBox(x, y, z, z + 0.9, 0.23),
      room: 0.2,
      ghost: true,
      deco: (at) => {
        const p = at(0.27, 0.27, 0);
        return (
          <g transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`}>
            <ellipse rx={r} ry={r * 0.6} class="sg-iso__shade" />
            <path
              class="sg-iso__walker"
              d={`M${-r} -2v${-r}a${r} ${r} 0 0 1 ${2 * r} 0v${r}a${r} ${r * 0.55} 0 0 1 ${-2 * r} 0z`}
            />
            <circle class="sg-iso__eye" cx={-4} cy={-r * 1.1} r={2.2} />
            <circle class="sg-iso__eye" cx={5} cy={-r * 1.1} r={2.2} />
          </g>
        );
      },
    },
  ];
}

function IsoSection() {
  const t = useT();
  const [{ x, y }, setAt] = useState({ x: 4, y: 5 });
  const [lifted, setLifted] = useState("");
  const items = isoItems(x, y).map((item) =>
    item.id === lifted ? { ...item, top: "var(--board-select)" } : item,
  );
  const go = (dir: Dir) => {
    const [dx, dy] = DELTA[dir];
    setAt((p) => ({
      x: Math.min(5, Math.max(0, p.x + dx)),
      y: Math.min(5, Math.max(0, p.y + dy)),
    }));
  };
  return (
    <Section title={t("styleguide.iso")}>
      <IsoBoard
        w={6}
        h={6}
        top={4}
        items={items}
        name={t("styleguide.sampleTitle")}
        mark={`${x},${y}`}
        onStep={go}
        onTap={(id) => setLifted((was) => (was === id ? "" : id))}
      />
    </Section>
  );
}

function BoardThemes() {
  const t = useT();
  return (
    <Section title={t("styleguide.boardThemes")}>
      <div class="themes">
        {THEMES.map((name) => (
          <div
            class="theme"
            key={name}
            data-board-theme={name === "default" ? undefined : name}
          >
            <TrailBoard />
            <IsoBoard
              w={6}
              h={6}
              top={4}
              items={isoItems(4, 5)}
              mark="4,5"
              name={name}
              review
            />
            <code>{name}</code>
          </div>
        ))}
      </div>
    </Section>
  );
}

/** Any ten types; only the score is the one that was asked for. */
const IQ_DONE: Done[] = Object.keys(clientTypes)
  .slice(0, 10)
  .map((type, i) => ({
    type,
    outcome: ([3, 2, 0, 1, 2] as const)[i % 5],
    ms: 0,
  }));

/** The result as a test just ended, without having to take one. */
function IqResult() {
  const t = useT();
  const [run, setRun] = useState({ score: 64, n: 0 });
  return (
    <Section title={t("styleguide.iq")}>
      <div class="samples">
        {[0, 25, 64, 100].map((score) => (
          <Button
            key={score}
            variant="secondary"
            onClick={() => setRun({ score, n: run.n + 1 })}
          >
            {score}%
          </Button>
        ))}
      </div>
      <ResultCard
        key={run.n}
        result={{
          score: run.score,
          margin: 11,
          size: 10,
          done: IQ_DONE,
          average: null,
          trend: null,
        }}
      />
    </Section>
  );
}

const Forces = () => (
  <Section title={useT()("styleguide.forces")}>
    <ForcesSpecimen />
  </Section>
);

const Dioramas = () => (
  <Section title={useT()("styleguide.dioramas")}>
    <DioramaSpecimen />
  </Section>
);

/** Every part, by its name in the texts and in the address (`#motion`). */
const PARTS = [
  ["palette", Palette],
  ["type", TypeScale],
  ["buttons", Buttons],
  ["icons", Icons],
  ["badges", BadgePictures],
  ["avatars", Avatars],
  ["chips", Chips],
  ["toast", ToastSection],
  ["modal", ModalSection],
  ["motion", Motion],
  ["regions", RegionsSection],
  ["path", PathSection],
  ["forces", Forces],
  ["dioramas", Dioramas],
  ["iso", IsoSection],
  ["shellBar", ShellBarSection],
  ["hints", HintsDemo],
  ["cards", CardsSection],
  ["iq", IqResult],
  ["boardThemes", BoardThemes],
] as const;

/** Under the top bar, with some room: a part whose top is above this is read. */
const READ_LINE = 120;

/** The part being read: the last one whose top went by, or the page's last. */
function useReading(): string {
  const [reading, setReading] = useState<string>(PARTS[0][0]);
  useEffect(() => {
    const look = () => {
      const { scrollHeight } = document.documentElement;
      const isEnd = innerHeight + scrollY >= scrollHeight - 2;
      const gone = PARTS.filter(([id]) => {
        const top = document.getElementById(id)?.getBoundingClientRect().top;
        return top !== undefined && (isEnd || top < READ_LINE);
      });
      setReading((gone.at(-1) ?? PARTS[0])[0]);
    };
    // The page came after the address, so the browser found no part there yet.
    document.getElementById(location.hash.slice(1))?.scrollIntoView();
    look();
    addEventListener("scroll", look, { passive: true });
    return () => removeEventListener("scroll", look);
  }, []);
  return reading;
}

function Contents() {
  const t = useT();
  const reading = useReading();
  return (
    <aside class="aside aside--left">
      <nav class="sg-toc" aria-label={t("styleguide.contents")}>
        {PARTS.map(([id]) => (
          <a
            key={id}
            class="sg-toc__link"
            href={`#${id}`}
            aria-current={id === reading ? "location" : undefined}
          >
            {t(`styleguide.${id}`)}
          </a>
        ))}
      </nav>
    </aside>
  );
}

export function Styleguide() {
  const t = useT();
  return (
    <div class="page-body styleguide has-aside">
      <TabTitle text={t("styleguide.title")} />
      <h1 class="page-title">{t("styleguide.title")}</h1>
      <Contents />
      {PARTS.map(([id, Part]) => (
        <div key={id} id={id} class="sg-part">
          <Part />
        </div>
      ))}
    </div>
  );
}
