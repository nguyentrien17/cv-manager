import { type Action, toast } from "sonner";
import type { EditorStore } from "./model/store";

/** Thông báo ở trang soạn nằm bên phải, phía bản xem trước, để không che menu và ô đang sửa bên trái. */
export const BESIDE_FORM = { position: "bottom-right" } as const;

/**
 * Nút trong thông báo. Thả tiêu điểm trước khi thông báo biến mất: nếu không, sonner nhớ ô cũ và
 * kéo con trỏ về đó khi thông báo cuối cùng đóng lại, có khi người dùng đang gõ ở ô khác.
 */
export const toastAction = (label: string, run: () => void): Action => ({
  label,
  onClick: (event) => {
    event.currentTarget.blur();
    run();
  },
});

/**
 * Báo một thay đổi lớn vừa làm, kèm nút hoàn tác. Người dùng sửa tiếp thì thông báo tự đóng,
 * vì khi đó nút này sẽ hoàn tác nhầm sang lần sửa sau.
 */
export function toastWithUndo(store: EditorStore, message: string, description?: string) {
  const after = store.input;
  const id = toast.success(message, {
    ...BESIDE_FORM,
    description,
    duration: 8000,
    action: toastAction("Hoàn tác", () => {
      if (store.input === after) store.undo();
    }),
  });
  const stop = store.subscribe(() => {
    if (store.input === after) return;
    stop();
    toast.dismiss(id);
  });
}
