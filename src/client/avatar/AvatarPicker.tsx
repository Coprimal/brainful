import type { ComponentChildren } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import {
  ANIMALS,
  type Animal,
  COLORS,
  type Color,
  randomAvatar,
  readAvatar,
} from "../../core/avatar.ts";
import { addMessages, type Locale, useT } from "../i18n";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { toast } from "../ui/Toast";
import { Avatar } from "./Avatar";
import { toPicture } from "./picture.ts";

type Names = Record<
  `avatar.${
    | Animal
    | Color
    | "edit"
    | "upload"
    | "random"
    | "unreadable"
    | "animals"
    | "colors"}`,
  string
>;

const names: Record<Locale, Names> = {
  en: {
    "avatar.edit": "Change avatar",
    "avatar.upload": "Upload a picture",
    "avatar.random": "Random",
    "avatar.unreadable": "This picture cannot be read. Try a JPG or PNG.",
    "avatar.animals": "Animal",
    "avatar.fox": "Fox",
    "avatar.cat": "Cat",
    "avatar.dog": "Dog",
    "avatar.bear": "Bear",
    "avatar.panda": "Panda",
    "avatar.rabbit": "Rabbit",
    "avatar.koala": "Koala",
    "avatar.tiger": "Tiger",
    "avatar.lion": "Lion",
    "avatar.monkey": "Monkey",
    "avatar.frog": "Frog",
    "avatar.pig": "Pig",
    "avatar.cow": "Cow",
    "avatar.mouse": "Mouse",
    "avatar.penguin": "Penguin",
    "avatar.owl": "Owl",
    "avatar.chicken": "Chicken",
    "avatar.duck": "Duck",
    "avatar.elephant": "Elephant",
    "avatar.hippo": "Hippo",
    "avatar.sheep": "Sheep",
    "avatar.deer": "Deer",
    "avatar.raccoon": "Raccoon",
    "avatar.hedgehog": "Hedgehog",
    "avatar.giraffe": "Giraffe",
    "avatar.zebra": "Zebra",
    "avatar.rhino": "Rhino",
    "avatar.crocodile": "Crocodile",
    "avatar.walrus": "Walrus",
    "avatar.sloth": "Sloth",
    "avatar.parrot": "Parrot",
    "avatar.bat": "Bat",
    "avatar.beaver": "Beaver",
    "avatar.octopus": "Octopus",
    "avatar.colors": "Color",
    "avatar.1": "Pink",
    "avatar.2": "Blue",
    "avatar.3": "Yellow",
    "avatar.4": "Green",
    "avatar.5": "Purple",
    "avatar.6": "Gray",
  },
  vi: {
    "avatar.edit": "Đổi avatar",
    "avatar.upload": "Tải ảnh lên",
    "avatar.random": "Ngẫu nhiên",
    "avatar.unreadable": "Không đọc được ảnh này. Hãy thử ảnh JPG hoặc PNG.",
    "avatar.animals": "Con vật",
    "avatar.fox": "Cáo",
    "avatar.cat": "Mèo",
    "avatar.dog": "Chó",
    "avatar.bear": "Gấu",
    "avatar.panda": "Gấu trúc",
    "avatar.rabbit": "Thỏ",
    "avatar.koala": "Gấu koala",
    "avatar.tiger": "Hổ",
    "avatar.lion": "Sư tử",
    "avatar.monkey": "Khỉ",
    "avatar.frog": "Ếch",
    "avatar.pig": "Heo",
    "avatar.cow": "Bò",
    "avatar.mouse": "Chuột",
    "avatar.penguin": "Chim cánh cụt",
    "avatar.owl": "Cú mèo",
    "avatar.chicken": "Gà",
    "avatar.duck": "Vịt",
    "avatar.elephant": "Voi",
    "avatar.hippo": "Hà mã",
    "avatar.sheep": "Cừu",
    "avatar.deer": "Hươu",
    "avatar.raccoon": "Gấu mèo",
    "avatar.hedgehog": "Nhím",
    "avatar.giraffe": "Hươu cao cổ",
    "avatar.zebra": "Ngựa vằn",
    "avatar.rhino": "Tê giác",
    "avatar.crocodile": "Cá sấu",
    "avatar.walrus": "Hải mã",
    "avatar.sloth": "Con lười",
    "avatar.parrot": "Vẹt",
    "avatar.bat": "Dơi",
    "avatar.beaver": "Hải ly",
    "avatar.octopus": "Bạch tuộc",
    "avatar.colors": "Màu",
    "avatar.1": "Hồng",
    "avatar.2": "Xanh dương",
    "avatar.3": "Vàng",
    "avatar.4": "Xanh lá",
    "avatar.5": "Tím",
    "avatar.6": "Xám",
  },
};
addMessages(names);

type View = "menu" | "animals" | "colors";

/**
 * The avatar with its edit button. That opens a small panel: an own picture,
 * the animals, the colours (each in the panel's place), or a random one.
 */
export function AvatarPicker({
  id,
  onPick,
  onPicture,
}: {
  id: string;
  onPick(id: string): void;
  /** A JPEG in base64; ends once it is saved, or was not. */
  onPicture(data: string): Promise<void>;
}) {
  const t = useT();
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const edit = useRef<HTMLSpanElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [view, setView] = useState<View | null>(null);
  const [busy, setBusy] = useState(false);
  const now = readAvatar(id); // null: an own picture, or none yet
  const animal = now?.animal ?? ANIMALS[0];
  const color = now?.color ?? COLORS[0];

  const close = () => {
    setView(null);
    edit.current?.querySelector("button")?.focus();
  };
  const open = view !== null;
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setView(null);
    };
    // Before the dialog's own Esc (modal.ts), which would close all of it.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      close();
    };
    // By Tab; null while the panel changes what it shows.
    const onFocus = (e: FocusEvent) => {
      const to = e.relatedTarget;
      if (to instanceof Node && !root.current?.contains(to)) setView(null);
    };
    const at = root.current;
    at?.addEventListener("focusout", onFocus);
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey, true);
    return () => {
      at?.removeEventListener("focusout", onFocus);
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [open]);
  useLayoutEffect(() => {
    const at = panel.current;
    const first = at?.querySelector<HTMLElement>("input:checked");
    (first ?? at?.querySelector("button"))?.focus({ preventScroll: true });
  }, [view]);

  const upload = async (picked: File | undefined) => {
    if (!picked) return;
    setBusy(true);
    try {
      await onPicture(await toPicture(picked));
    } catch {
      toast(t("avatar.unreadable"));
    }
    setBusy(false);
  };
  const random = () => {
    let next = id;
    while (next === id) next = randomAvatar();
    onPick(next);
  };

  const sub = (title: string, items: ComponentChildren) => (
    <>
      <div class="picker__head">
        <Button
          variant="icon"
          size="sm"
          icon="back"
          label={t("common.back")}
          onClick={() => setView("menu")}
        />
        {title}
      </div>
      <div class="picker__grid" role="radiogroup" aria-label={title}>
        {items}
      </div>
    </>
  );
  const item = (
    text: string,
    face: ComponentChildren,
    onClick: () => void,
    more?: "next",
    disabled = false,
  ) => (
    <button
      type="button"
      class="menu__item"
      disabled={disabled}
      onClick={onClick}
    >
      <span class="picker__icon">{face}</span>
      <span class="picker__text">{text}</span>
      {more && <Icon name={more} size={16} />}
    </button>
  );

  return (
    <div class="picker" ref={root}>
      <span class="picker__face" ref={edit} aria-busy={busy}>
        <Avatar id={id} size={72} />
        {busy && (
          <span
            class="picker__busy"
            role="status"
            aria-label={t("common.loading")}
          >
            <span class="spinner" />
          </span>
        )}
        <Button
          variant="icon"
          size="sm"
          icon="pencil"
          class="picker__edit"
          label={t("avatar.edit")}
          data-tip={open ? undefined : t("avatar.edit")}
          aria-expanded={open}
          onClick={() => (open ? close() : setView("menu"))}
        />
      </span>
      <input
        ref={file}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          upload(e.currentTarget.files?.[0]);
          e.currentTarget.value = ""; // the same file can be picked again
        }}
      />
      {view && (
        // biome-ignore lint/a11y/useSemanticElements: a fieldset needs a legend, this has its name
        <div
          ref={panel}
          class={`picker__panel picker__panel--${view}`}
          role="group"
          aria-label={t("avatar.edit")}
        >
          {view === "menu" && (
            <>
              {item(
                t("avatar.upload"),
                <Icon name="share" size={16} />,
                () => {
                  close();
                  file.current?.click();
                },
                undefined,
                busy,
              )}
              {item(
                t("avatar.animals"),
                <Avatar id={`${animal}-${color}`} size={16} />,
                () => setView("animals"),
                "next",
              )}
              {item(
                t("avatar.colors"),
                <span class={`picker__color avatar--${color}`} />,
                () => setView("colors"),
                "next",
                !now, // an own picture has none
              )}
              {item(
                t("avatar.random"),
                <Icon name="shuffle" size={16} />,
                random, // stays open: press again for another one
              )}
            </>
          )}
          {view === "animals" &&
            sub(
              t("avatar.animals"),
              ANIMALS.map((a) => (
                <label key={a} class="picker__item" data-tip={t(`avatar.${a}`)}>
                  <input
                    type="radio"
                    name="avatar-animal"
                    aria-label={t(`avatar.${a}`)}
                    checked={a === now?.animal}
                    onChange={() => onPick(`${a}-${color}`)}
                  />
                  <Avatar id={`${a}-${color}`} />
                </label>
              )),
            )}
          {view === "colors" &&
            sub(
              t("avatar.colors"),
              COLORS.map((c) => (
                <label key={c} class="picker__item" data-tip={t(`avatar.${c}`)}>
                  <input
                    type="radio"
                    name="avatar-color"
                    aria-label={t(`avatar.${c}`)}
                    checked={c === now?.color}
                    onChange={() => onPick(`${animal}-${c}`)}
                  />
                  <span class={`picker__color avatar--${c}`} />
                </label>
              )),
            )}
        </div>
      )}
    </div>
  );
}
