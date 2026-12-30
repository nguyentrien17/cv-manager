import { useEffect, useRef } from "react";

export type Shortcuts = { save: () => void; undo: () => void; redo: () => void };

/**
 * Bấm vào bản xem trước là tiêu điểm chuyển vào khung riêng, phím tắt không tới được trang chính
 * và Ctrl+S sẽ mở hộp lưu trang của trình duyệt. Chuyển tiếp các phím đó ra ngoài.
 */
export function forwardShortcuts(doc: Document) {
  doc.addEventListener("keydown", forward);
}
function forward(event: KeyboardEvent) {
  if (!event.ctrlKey && !event.metaKey) return;
  const allowed = window.dispatchEvent(new KeyboardEvent("keydown", { ...pick(event), bubbles: true, cancelable: true }));
  if (!allowed) event.preventDefault();
}
const pick = ({ key, code, ctrlKey, metaKey, shiftKey, altKey }: KeyboardEvent) => ({
  key,
  code,
  ctrlKey,
  metaKey,
  shiftKey,
  altKey,
});

/** Ctrl/Cmd+S lưu, Ctrl/Cmd+Z hoàn tác, Ctrl+Y hoặc Ctrl+Shift+Z làm lại. */
export function useShortcuts(actions: Shortcuts) {
  const latest = useRef(actions);
  useEffect(() => {
    latest.current = actions;
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      const action =
        key === "s" && !event.shiftKey ? "save" : key === "z" ? (event.shiftKey ? "redo" : "undo") : key === "y" ? "redo" : null;
      if (!action) return;
      // Ô nhập trong hộp thoại không thuộc CV: để trình duyệt tự hoàn tác.
      const inDialog = document.querySelector('[role="dialog"], [role="alertdialog"]') !== null;
      if (inDialog && action !== "save") return;
      event.preventDefault();
      if (!inDialog) latest.current[action]();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
