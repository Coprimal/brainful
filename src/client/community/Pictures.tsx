import { useEffect, useState } from "preact/hooks";
import { z } from "zod";
import { pictureId } from "../../core/avatar.ts";
import { adminStatus } from "../admin.ts";
import { api, isStatus } from "../api.ts";
import { Avatar } from "../avatar/Avatar";
import { addMessages, useLocale, useT } from "../i18n";
import "../create/create.css";
import "../shop/shop.css";
import { Button } from "../ui/Button";
import { toast } from "../ui/Toast";
import "./community.css";

addMessages({
  en: {
    "pictures.title": "Pictures",
    "pictures.none": "No pictures.",
    "pictures.remove": "Remove",
    "pictures.sure": "Really remove?",
    "pictures.done": "The picture is removed.",
  },
  vi: {
    "pictures.title": "Ảnh",
    "pictures.none": "Chưa có ảnh nào.",
    "pictures.remove": "Gỡ",
    "pictures.sure": "Gỡ thật chứ?",
    "pictures.done": "Đã gỡ ảnh.",
  },
});

const Answer = z.object({
  pictures: z.array(
    z.object({ avatar: z.string(), nickname: z.string(), at: z.number() }),
  ),
});
type Picture = z.infer<typeof Answer>["pictures"][number];

/** The pictures players uploaded as avatars, newest first. */
export function usePictures() {
  const [list, setList] = useState<Picture[]>();
  const [failed, setFailed] = useState(false);
  const load = async () => {
    setFailed(false);
    try {
      setList(Answer.parse(await api("GET", "/api/admin/pictures")).pictures);
    } catch {
      setFailed(true);
    }
  };
  useEffect(() => {
    load();
  }, []);
  return { list, failed, load };
}

/** On /admin, in a tab of Reports.tsx: a row for each of them. */
export function Pictures({ list, load }: ReturnType<typeof usePictures>) {
  const t = useT();
  const locale = useLocale();
  /** The one whose button was pressed once, and the one on its way. */
  const [asked, setAsked] = useState("");
  const [busy, setBusy] = useState("");

  const remove = async (avatar: string) => {
    if (asked !== avatar) return setAsked(avatar);
    setBusy(avatar);
    try {
      await api("DELETE", `/api/admin/pictures/${pictureId(avatar)}`);
      toast(t("pictures.done"));
    } catch (e) {
      // Gone already, by its player: the list says so.
      if (!isStatus(e, 404)) toast(t("common.failed"));
      if (isStatus(e, 403)) adminStatus().catch(() => {});
    }
    await load();
    setBusy("");
    setAsked("");
  };

  return (
    <ul class="made">
      {list?.map(({ avatar, nickname, at }) => (
        <li key={avatar} class="shop__item">
          <Avatar id={avatar} size={48} />
          <div class="shop__text">
            <h3 class="made__title">{nickname}</h3>
            <p class="note">
              {new Date(at).toLocaleDateString(locale, {
                dateStyle: "medium",
              })}
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            disabled={busy !== ""}
            aria-label={`${t(asked === avatar ? "pictures.sure" : "pictures.remove")} ${nickname}`}
            onClick={() => remove(avatar)}
          >
            {t(asked === avatar ? "pictures.sure" : "pictures.remove")}
          </Button>
        </li>
      ))}
    </ul>
  );
}
