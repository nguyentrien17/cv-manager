import { useBlocker } from "@tanstack/react-router";
import { useCallback, useState } from "react";
import { exactTime } from "../shell/time";
import { Button, Modal } from "../ui";
import { describeChanges } from "./model/changes";
import { toInput } from "./model/store";
import { useEditor, useStore } from "./state";
import { toastWithUndo } from "./toasts";
import { forgetDraft } from "./useDraft";
import type { Saver } from "./useSave";

/** CV đã được lưu ở thẻ hoặc máy khác trong lúc đang sửa ở đây. */
export function ConflictDialog({ saver }: { saver: Saver }) {
  const store = useStore();
  const mine = useEditor((state) => state.history.present);
  const { conflict } = saver;
  if (!conflict) return null;
  const changes = describeChanges(toInput(conflict), mine);
  return (
    <Modal
      open
      onOpenChange={(open) => !open && saver.closeConflict()}
      title="CV này vừa được lưu ở nơi khác"
      footer={
        <>
          <Button
            onClick={() => {
              saver.takeTheirs();
              toastWithUndo(store, "Đã mở bản kia", "Bấm Hoàn tác nếu muốn lấy lại bản của bạn.");
            }}
          >
            Mở bản kia
          </Button>
          <Button variant="primary" onClick={saver.keepMine}>
            Giữ bản của tôi
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <p>
          Một thẻ hoặc máy khác đã lưu CV này lúc <strong>{exactTime(conflict.updatedAt)}</strong>, sau khi bạn mở nó ở đây.
        </p>
        <p>
          {changes.length > 0 ? (
            <>
              Bản của bạn khác bản đó ở: <strong className="font-semibold">{changes.join(", ")}</strong>.
            </>
          ) : (
            "Nội dung hai bản giống nhau."
          )}
        </p>
        <ul className="list-disc space-y-1 pl-5 text-muted">
          <li>
            <strong className="text-ink">Giữ bản của tôi</strong>: lưu bản đang mở ở đây. Bản kia vẫn còn trong thẻ Lịch sử.
          </li>
          <li>
            <strong className="text-ink">Mở bản kia</strong>: thay bằng bản vừa lưu ở nơi khác. Hoàn tác là lấy lại được bản
            của bạn.
          </li>
        </ul>
      </div>
    </Modal>
  );
}

/** Hỏi khi rời trang soạn mà còn thay đổi chưa lưu. */
export function LeaveGuard({ cvId, saver }: { cvId: string; saver: Saver }) {
  const store = useStore();
  const [saving, setSaving] = useState(false);
  const isDirty = useCallback(() => store.get().dirty, [store]);
  const blocker = useBlocker({ shouldBlockFn: isDirty, enableBeforeUnload: isDirty, withResolver: true });
  if (blocker.status !== "blocked") return null;

  const saveAndLeave = async () => {
    setSaving(true);
    const done = await saver.save().catch(() => false);
    setSaving(false);
    if (done) blocker.proceed();
    else blocker.reset();
  };
  return (
    <Modal
      open
      onOpenChange={(open) => !open && blocker.reset()}
      title="Lưu trước khi rời trang?"
      footer={
        <>
          <Button
            variant="ghost"
            className="mr-auto text-danger!"
            onClick={() => {
              forgetDraft(cvId);
              blocker.proceed();
            }}
          >
            Bỏ thay đổi
          </Button>
          <Button data-first-focus onClick={() => blocker.reset()}>
            Ở lại
          </Button>
          <Button variant="primary" loading={saving} onClick={() => void saveAndLeave()}>
            Lưu rồi rời đi
          </Button>
        </>
      }
    >
      <p>CV này có thay đổi chưa lưu. Bỏ thay đổi thì không lấy lại được.</p>
    </Modal>
  );
}
