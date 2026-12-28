import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import type { ReportReason } from "../../core/creation.ts";
import { adminStatus } from "../admin.ts";
import { api, isStatus } from "../api.ts";
import "../create/create.css";
import { addMessages, useLocale, useT } from "../i18n";
import { LoadFailed } from "../level/LevelList";
import { useModal } from "../modal";
import "../shop/shop.css";
import { clientType } from "../types/registry.ts";
import { AdminCard, AdminTabs } from "../ui/AdminCard";
import { Button } from "../ui/Button";
import { DifficultyChip } from "../ui/Chip";
import { Icon } from "../ui/Icon";
import { toast } from "../ui/Toast";
import "./community.css";
import { Pictures, usePictures } from "./Pictures";
import { ReasonChoice } from "./ReportDialog";
import {
  byCount,
  type Removed,
  type Reported,
  ReportLists,
} from "./reasons.ts";
import "./strings.ts";

addMessages({
  en: {
    "reports.title": "Moderation",
    "reports.open": "Reported levels",
    "reports.none": "Nothing reported.",
    "reports.gone": "Removed levels",
    "reports.noneGone": "Nothing removed.",
    "reports.counts": "Plays: {plays} · Solved: {solves}",
    "reports.offensive-title": "Offensive title",
    "reports.broken": "Broken",
    "reports.copied": "Copied",
    "reports.other": "Something else",
    "reports.remove": "Remove",
    "reports.dismiss": "Dismiss",
    "reports.restore": "Restore",
    "reports.removeTitle": "Remove this level?",
    "reports.removeText":
      'Nobody can play "{title}" any more. Its author sees the reason.',
    "reports.reason": "Reason",
    "reports.did.remove": "The level is removed.",
    "reports.did.dismiss": "The reports are closed.",
    "reports.did.restore": "The level is back.",
    "reports.changed": "Somebody changed this level meanwhile.",
    "reports.ended": "Admin mode has ended. Please sign in again.",
  },
  vi: {
    "reports.title": "Kiểm duyệt",
    "reports.open": "Màn bị báo cáo",
    "reports.none": "Không có báo cáo nào.",
    "reports.gone": "Màn đã gỡ",
    "reports.noneGone": "Chưa gỡ màn nào.",
    "reports.counts": "Lượt chơi: {plays} · Đã giải: {solves}",
    "reports.offensive-title": "Tên phản cảm",
    "reports.broken": "Bị lỗi",
    "reports.copied": "Sao chép",
    "reports.other": "Lý do khác",
    "reports.remove": "Gỡ",
    "reports.dismiss": "Bỏ qua",
    "reports.restore": "Khôi phục",
    "reports.removeTitle": "Gỡ màn này?",
    "reports.removeText":
      'Sẽ không ai chơi được "{title}" nữa. Người tạo sẽ thấy lý do.',
    "reports.reason": "Lý do",
    "reports.did.remove": "Đã gỡ màn chơi.",
    "reports.did.dismiss": "Đã đóng các báo cáo.",
    "reports.did.restore": "Màn chơi đã trở lại.",
    "reports.changed": "Màn này vừa được ai đó thay đổi.",
    "reports.ended": "Chế độ admin đã kết thúc. Hãy đăng nhập lại nhé.",
  },
});

type Change =
  | { action: "remove"; reason: ReportReason }
  | { action: "dismiss" | "restore" };

/** The lists after a change, until the server's own come. */
function changed(lists: ReportLists, id: string, body: Change): ReportLists {
  const level = lists.open.find((l) => l.id === id);
  const removed = lists.removed.filter((l) => l.id !== id);
  return {
    open: lists.open.filter((l) => l.id !== id),
    removed:
      level && body.action === "remove"
        ? [{ ...level, reason: body.reason }, ...removed]
        : removed,
  };
}

/**
 * On /admin: the levels players reported, the removed ones and the players'
 * pictures, in a tab each.
 */
export function Reports() {
  const t = useT();
  const pictures = usePictures();
  const [lists, setLists] = useState<ReportLists>();
  const [failed, setFailed] = useState(false);
  /** The levels being changed. */
  const [busy, setBusy] = useState<readonly string[]>([]);
  const [removing, setRemoving] = useState<Reported | null>(null);
  const turn = useRef(0); // only the newest answer counts

  /** The page turns to its password form as soon as the server says so. */
  const ended = () => {
    toast(t("reports.ended"));
    adminStatus().catch(() => setFailed(true));
  };
  const load = async () => {
    const at = ++turn.current;
    setFailed(false);
    try {
      const next = ReportLists.parse(await api("GET", "/api/admin/reports"));
      if (at === turn.current) setLists(next);
    } catch (e) {
      if (at !== turn.current) return;
      if (isStatus(e, 403)) ended();
      else setFailed(true);
    }
  };
  useEffect(() => {
    load();
    return () => {
      turn.current = Number.NaN; // equals nothing: no answer counts any more
    };
  }, []);

  /** False when nothing came of it, so it can be tried again. */
  const change = async (id: string, body: Change): Promise<boolean> => {
    setBusy((ids) => [...ids, id]);
    try {
      await api("POST", `/api/admin/creations/${id}`, body);
      toast(t(`reports.did.${body.action}`));
      // Right at once, then as the server has it.
      setLists((l) => l && changed(l, id, body));
      load();
      return true;
    } catch (e) {
      if (isStatus(e, 409) || isStatus(e, 404)) {
        toast(t("reports.changed"));
        await load();
        return true;
      }
      if (isStatus(e, 403)) ended();
      else toast(t("common.failed"));
      return false;
    } finally {
      setBusy((ids) => ids.filter((other) => other !== id));
    }
  };

  const tabs = [
    {
      name: t("reports.open"),
      isLost: failed,
      count: lists?.open.length,
      none: t("reports.none"),
      rows: (
        <ul class="made">
          {lists?.open.map((level) => (
            <OpenRow
              key={level.id}
              level={level}
              busy={busy.includes(level.id)}
              onRemove={() => setRemoving(level)}
              onDismiss={() => change(level.id, { action: "dismiss" })}
            />
          ))}
        </ul>
      ),
    },
    {
      name: t("reports.gone"),
      isLost: failed,
      count: lists?.removed.length,
      none: t("reports.noneGone"),
      rows: (
        <ul class="made">
          {lists?.removed.map((level) => (
            <RemovedRow
              key={level.id}
              level={level}
              busy={busy.includes(level.id)}
              onRestore={() => change(level.id, { action: "restore" })}
            />
          ))}
        </ul>
      ),
    },
    {
      name: t("pictures.title"),
      isLost: pictures.failed,
      count: pictures.list?.length,
      none: t("pictures.none"),
      rows: <Pictures {...pictures} />,
    },
  ];
  const retry = () => {
    if (failed) load();
    if (pictures.failed) pictures.load();
  };
  return (
    <AdminCard icon="flag" tone="sun" title={t("reports.title")}>
      <AdminTabs
        group="reports"
        label={t("reports.title")}
        tabs={tabs.map(({ name, isLost, count }) => ({
          name,
          count: isLost ? "!" : count,
        }))}
      >
        {(i) => {
          const { isLost, count, none, rows } = tabs[i];
          return (
            <>
              {isLost && <LoadFailed onRetry={retry} />}
              {!isLost && count === undefined && (
                <div class="skel made__wait" aria-busy="true" />
              )}
              {count === 0 ? <p class="note">{none}</p> : count && rows}
            </>
          );
        }}
      </AdminTabs>
      {removing && (
        <RemoveDialog
          level={removing}
          busy={busy.includes(removing.id)}
          onRemove={(reason) =>
            change(removing.id, { action: "remove", reason })
          }
          onClose={() => setRemoving(null)}
        />
      )}
    </AdminCard>
  );
}

function OpenRow({
  level,
  busy,
  onRemove,
  onDismiss,
}: {
  level: Reported;
  busy: boolean;
  onRemove(): void;
  onDismiss(): void;
}) {
  const t = useT();
  const title = level.title || t("made.untitled");
  return (
    <Row
      level={level}
      facts={
        <>
          <DifficultyChip difficulty={level.difficulty} />
          <span>
            {t("reports.counts", {
              plays: String(level.plays),
              solves: String(level.solves),
            })}
          </span>
        </>
      }
      reasons={byCount(level.reasons).map(([reason, n]) => (
        <span key={reason} class="chip">
          {t(`reports.${reason}`)} × {n}
        </span>
      ))}
    >
      <a
        class="btn btn--secondary btn--sm"
        href={`/play/${level.id}`}
        aria-label={`${t("list.play")}: ${title}`}
      >
        {t("list.play")}
      </a>
      <Button
        variant="secondary"
        size="sm"
        disabled={busy}
        aria-label={`${t("reports.remove")}: ${title}`}
        onClick={onRemove}
      >
        {t("reports.remove")}
      </Button>
      <Button
        variant="secondary"
        size="sm"
        disabled={busy}
        aria-label={`${t("reports.dismiss")}: ${title}`}
        onClick={onDismiss}
      >
        {t("reports.dismiss")}
      </Button>
    </Row>
  );
}

function RemovedRow({
  level,
  busy,
  onRestore,
}: {
  level: Removed;
  busy: boolean;
  onRestore(): void;
}) {
  const t = useT();
  return (
    <Row
      level={level}
      reasons={
        level.reason && <span class="chip">{t(`reports.${level.reason}`)}</span>
      }
    >
      <Button
        variant="secondary"
        size="sm"
        disabled={busy}
        aria-label={`${t("reports.restore")}: ${level.title || t("made.untitled")}`}
        onClick={onRestore}
      >
        {t("reports.restore")}
      </Button>
    </Row>
  );
}

/** A level as on /create, with its maker; `children` are the buttons. */
function Row({
  level,
  facts,
  reasons,
  children,
}: {
  level: Reported | Removed;
  facts?: ComponentChildren;
  reasons: ComponentChildren;
  children: ComponentChildren;
}) {
  const t = useT();
  const locale = useLocale();
  const type = clientType(level.type);
  const Art = type?.art;
  return (
    <li class="shop__item">
      <span class="lcard__art" style={type && { "--card-accent": type.accent }}>
        {Art && <Art size={48} />}
      </span>
      <div class="shop__text">
        <h3 class="made__title">{level.title || t("made.untitled")}</h3>
        <p class="note made__what">
          <span>
            {type ? type.name[locale] : level.type} ·{" "}
            {t("made.by", { name: level.author || t("made.deleted") })}
          </span>
          {facts}
        </p>
        <p class="made__what">{reasons}</p>
      </div>
      <div class="made__actions">{children}</div>
    </li>
  );
}

/** Asks for the reason, then takes the level down. */
function RemoveDialog({
  level,
  busy,
  onRemove,
  onClose,
}: {
  level: Reported;
  busy: boolean;
  /** False when it failed: the dialog stays. */
  onRemove(reason: ReportReason): Promise<boolean>;
  onClose(): void;
}) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const close = useModal(ref, onClose);
  const [reason, setReason] = useState(byCount(level.reasons)[0]?.[0]);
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
        aria-labelledby="remove-title"
        tabIndex={-1}
      >
        <div class="dialog__header">
          <h2 id="remove-title" class="dialog__title">
            {t("reports.removeTitle")}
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
          <p class="made__title">
            {t("reports.removeText", {
              title: level.title || t("made.untitled"),
            })}
          </p>
          <ReasonChoice
            label={t("reports.reason")}
            value={reason}
            disabled={busy}
            onPick={setReason}
          />
        </div>
        <div class="dialog__footer">
          <Button variant="secondary" size="sm" onClick={close}>
            {t("common.cancel")}
          </Button>
          <Button
            size="sm"
            disabled={busy || !reason}
            onClick={async () => {
              if (reason && (await onRemove(reason))) close();
            }}
          >
            {t("reports.remove")}
          </Button>
        </div>
      </div>
    </div>
  );
}
