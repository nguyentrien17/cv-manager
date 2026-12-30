import { useBlocker } from "@tanstack/react-router";
import { useEffect, useId } from "react";
import { useConfirm } from "../ui";

const dirtyForms = new Set<string>();

/** Có biểu mẫu nào đang sửa dở không. Nút Đăng xuất hỏi điều này trước khi gọi máy chủ. */
export const hasUnsaved = () => dirtyForms.size > 0;

export const LEAVE_QUESTION = {
  title: "Rời trang mà không lưu?",
  body: "Những thay đổi chưa lưu trên trang này sẽ mất.",
  confirmLabel: "Bỏ thay đổi",
  cancelLabel: "Ở lại",
  danger: true,
};

/** Hỏi lại khi chuyển trang, đăng xuất hoặc đóng thẻ trình duyệt mà còn thay đổi chưa lưu. */
export function useUnsavedGuard(dirty: boolean) {
  const confirm = useConfirm();
  const id = useId();

  useEffect(() => {
    if (!dirty) return;
    dirtyForms.add(id);
    return () => {
      dirtyForms.delete(id);
    };
  }, [dirty, id]);

  useBlocker({
    disabled: !dirty,
    shouldBlockFn: async ({ current, next }) =>
      current.pathname !== next.pathname && !(await confirm(LEAVE_QUESTION)),
  });
}
