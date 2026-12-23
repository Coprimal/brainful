import { ADMIN_OWNER } from "../../core/creation.ts";
import { useAdminAnswer } from "../admin.ts";
import { useMe } from "../store/game.ts";

/** Whose drafts the pages show; `name` is the credit in a test play. */
export type Owner = { id: string; name: string };

const ADMIN: Owner = { id: ADMIN_OWNER, name: "Brainful" };

/**
 * The signed-in player, else the admin. The requests say which of the two
 * (`creationsPath`), so the worker never takes one for the other. Null: neither. Undefined: the worker has not said yet if this is the admin.
 */
export function useOwner(): Owner | null | undefined {
  const me = useMe();
  const admin = useAdminAnswer();
  if (me) return { id: me.id, name: me.nickname };
  return admin ? ADMIN : admin === false ? null : undefined;
}
