import { type RefObject, useEffect } from "react";
import { useEditor } from "./state";

const FOCUSABLE = "input:not([hidden]), textarea, select, button";

/** Đủ để menu vừa bấm đóng hẳn: lúc đóng, nó tự trả tiêu điểm về nút mở menu và sẽ giành mất ô cần sửa. */
const MENU_CLOSED_MS = 60;

/** Tìm ô theo đường dẫn; ô không có trên màn hình thì lấy phần chứa nó. */
function findField(root: HTMLElement, path: string): HTMLElement | null {
  const keys = path.split(".");
  for (let length = keys.length; length > 0; length--) {
    const element = root.querySelector<HTMLElement>(`[data-path="${CSS.escape(keys.slice(0, length).join("."))}"]`);
    if (element) return element;
  }
  return null;
}

/** Cuộn tới ô mà trạng thái yêu cầu: ô báo lỗi, ô vừa hoàn tác hoặc mục vừa thêm. */
export function useReveal(pane: RefObject<HTMLElement | null>) {
  const target = useEditor((state) => state.target);
  useEffect(() => {
    if (!target) return;
    const timer = setTimeout(() => {
      const root = pane.current;
      const element = root && findField(root, target.field);
      if (!element) return;
      const box = element.getBoundingClientRect();
      const view = root.getBoundingClientRect();
      if (box.top < view.top + 56 || box.bottom > view.bottom)
        element.scrollIntoView({ block: box.height > view.height * 0.7 ? "start" : "center" });
      if (target.focus) {
        const control = element.matches(FOCUSABLE) ? element : element.querySelector<HTMLElement>(FOCUSABLE);
        control?.focus({ preventScroll: true });
      } else
        element.animate(
          [{ boxShadow: "0 0 0 4px rgb(11 79 179 / 0.4)" }, { boxShadow: "0 0 0 4px rgb(11 79 179 / 0)" }],
          { duration: 1200, easing: "ease-in" },
        );
    }, MENU_CLOSED_MS);
    return () => clearTimeout(timer);
  }, [target, pane]);
}
