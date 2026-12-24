import {
  ANIMALS,
  type Animal,
  COLORS,
  type Color,
  readAvatar,
} from "../../core/avatar.ts";
import { addMessages, type Locale, useT } from "../i18n";
import { Avatar } from "./Avatar";

type Names = Record<
  `avatar.${Animal | Color}` | "avatar.animals" | "avatar.colors",
  string
>;

const names: Record<Locale, Names> = {
  en: {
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

/** Picks an avatar: one of the animals, on one of the colours. */
export function AvatarPicker({
  id,
  onPick,
}: {
  id: string;
  onPick(id: string): void;
}) {
  const t = useT();
  const now = readAvatar(id); // null: none is picked yet, the first ones fill in
  const animal = now?.animal ?? ANIMALS[0];
  const color = now?.color ?? COLORS[0];
  return (
    <div class="picker">
      <Avatar id={id} size={72} />
      <fieldset class="picker__group">
        <legend>{t("avatar.animals")}</legend>
        <div class="picker__grid">
          {ANIMALS.map((a) => (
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
          ))}
        </div>
      </fieldset>
      <fieldset class="picker__group">
        <legend>{t("avatar.colors")}</legend>
        <div class="picker__grid">
          {COLORS.map((c) => (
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
          ))}
        </div>
      </fieldset>
    </div>
  );
}
