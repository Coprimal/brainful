import { useEffect, useState } from "preact/hooks";
import { z } from "zod";
import { pictureId } from "../../core/avatar.ts";
import { adminStatus } from "../admin.ts";
import { api, isStatus } from "../api.ts";
import { Avatar } from "../avatar/Avatar";
import { addMessages, useLocale, useT } from "../i18n";
import { LoadFailed } from "../level/LevelList";
import "../create/create.css";
import "../shop/shop.css";
import { AdminCard } from "../ui/AdminCard";
import { Button } from "../ui/Button";
import { toast } from "../ui/Toast";
import "./community.css";

addMessages({
  en: {
    "pictures.title": "Players' pictures",
    "pictures.none": "No pictures.",
    "pictures.remove": "Remove",
    "pictures.sure": "Really remove?",
    "pictures.done": "The picture is removed.",
  },
  vi: {
    "pictures.title": "Ảnh của người chơi",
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

/** On /admin: the pictures players uploaded as avatars, newest first. */
export function Pictures() {
  const t = useT();
  const locale = useLocale();
  const [list, setList] = useState<Picture[]>();
  const [failed, setFailed] = useState(false);
  /** The one whose button was pressed once, and the one on its way. */
  const [asked, setAsked] = useState("");
  const [busy, setBusy] = useState("");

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
    <AdminCard
      icon="user"
      tone="coral"
      title={t("pictures.title")}
      count={list?.length}
      note={list?.length === 0 && t("pictures.none")}
    >
      {failed && <LoadFailed onRetry={load} />}
      {!list && !failed && <div class="skel made__wait" aria-busy="true" />}
      {list && list.length > 0 && (
        <ul class="made">
          {list.map(({ avatar, nickname, at }) => (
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
      )}
    </AdminCard>
  );
}
