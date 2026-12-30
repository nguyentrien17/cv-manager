import type { CSSProperties } from "react";
import { Toaster } from "sonner";

// sonner có bảng màu riêng, chữ cảnh báo chỉ đạt tương phản 3:1. Thay bằng màu chung của trang quản trị.
const COLORS = {
  "--width": "26rem",
  "--normal-bg": "var(--color-surface)",
  "--normal-border": "var(--color-line-strong)",
  "--normal-text": "var(--color-ink)",
  "--success-bg": "var(--color-ok-soft)",
  "--success-border": "var(--color-ok)",
  "--success-text": "var(--color-ok)",
  "--warning-bg": "var(--color-warn-soft)",
  "--warning-border": "var(--color-warn)",
  "--warning-text": "var(--color-warn)",
  "--error-bg": "var(--color-danger-soft)",
  "--error-border": "var(--color-danger)",
  "--error-text": "var(--color-danger)",
} as CSSProperties;

const FOCUS_RING = "focus-visible:outline-2! focus-visible:outline-offset-2! focus-visible:outline-brand!";

/** Thông báo ngắn ở đáy màn hình, dùng chung cho mọi trang. Gọi bằng `toast` của sonner. */
export function Toasts() {
  return (
    <Toaster
      position="bottom-center"
      richColors
      closeButton
      containerAriaLabel="Thông báo"
      // Trên điện thoại, chừa chỗ cho thanh điều hướng ở đáy.
      mobileOffset={{ bottom: "calc(4.25rem + env(safe-area-inset-bottom))" }}
      style={COLORS}
      toastOptions={{
        className: "font-sans",
        duration: 6000,
        closeButtonAriaLabel: "Đóng thông báo",
        // Dấu ! là cần thiết: CSS của sonner không nằm trong lớp nào nên luôn thắng lớp Tailwind.
        classNames: {
          // Không đủ chỗ thì nút xuống dòng riêng, thay vì ép chữ thành một cột hẹp.
          toast: "flex-wrap gap-2.5! rounded-xl! text-sm!",
          content: "flex-[1_1_14rem]!",
          title: "font-semibold!",
          description: "text-ink!",
          actionButton: `h-9! rounded-lg! border! border-solid! border-line-strong! bg-surface! px-3! text-sm! font-semibold! text-ink! hover:bg-canvas! pointer-coarse:h-11! pointer-coarse:px-4! ${FOCUS_RING}`,
          // Nút tròn chỉ 20px, nên thêm vùng bấm 44px vô hình quanh nó.
          closeButton: `after:absolute after:-top-3 after:-left-1.5 after:size-11 after:content-[''] ${FOCUS_RING}`,
        },
      }}
    />
  );
}
