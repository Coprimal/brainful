import { useNewDraft } from "../create/actions.tsx";
import { copyLevel } from "../create/entries.ts";
import { addMessages, useT } from "../i18n";
import { account } from "../store/game.ts";
import { Button } from "../ui/Button";

addMessages({
  en: { "made.edit": "Edit a copy" },
  vi: { "made.edit": "Sửa trên bản sao" },
});

/** On one's own level, which is final: opens a draft made from it. */
export function EditCopy({ id, title }: { id: string; title: string }) {
  const t = useT();
  const { busy, make } = useNewDraft();
  const edit = () => {
    const me = account.me();
    if (me) make(id, () => copyLevel(me.id, id, title, t("create.untitled")));
  };
  return (
    <Button
      variant="icon"
      icon="pencil"
      label={t("made.edit")}
      data-tip={t("made.edit")}
      disabled={busy !== null}
      aria-busy={busy !== null}
      onClick={edit}
    />
  );
}
