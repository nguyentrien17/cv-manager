import { LoaderCircle, type LucideIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cx } from "./cx";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-brand text-white hover:bg-brand-strong",
  secondary: "border border-line-strong bg-surface text-ink hover:bg-canvas",
  ghost: "text-ink hover:bg-ink/6",
  danger: "bg-danger text-white hover:bg-danger/90",
};

const BASE =
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-lg font-semibold whitespace-nowrap transition-colors " +
  "aria-disabled:cursor-not-allowed aria-disabled:opacity-50 pointer-coarse:min-h-11";

/**
 * Khoá nút mà vẫn giữ tiêu điểm. Thuộc tính `disabled` làm nút đang được chọn mất tiêu điểm ngay, nên người
 * dùng bàn phím vừa bấm Lưu là phải Tab lại từ đầu trang. Chặn click cũng chặn luôn phím Enter gửi biểu mẫu.
 */
function lock(locked: boolean | undefined): ComponentProps<"button"> {
  if (!locked) return {};
  return { "aria-disabled": true, onClick: (event) => event.preventDefault(), onPointerDown: undefined, onKeyDown: undefined };
}

/** Lớp dùng chung để thẻ <a> hoặc <Link> trông giống nút. */
export function buttonClass(variant: Variant = "secondary", size: Size = "md", className?: string): string {
  return cx(BASE, size === "sm" ? "min-h-8 px-3 text-sm" : "min-h-10 px-4 text-[15px]", VARIANTS[variant], className);
}

export type ButtonProps = ComponentProps<"button"> & {
  variant?: Variant;
  size?: Size;
  icon?: LucideIcon;
  /** Đang xử lý: khoá nút và thay biểu tượng bằng vòng quay. */
  loading?: boolean;
};

export function Button({
  variant = "secondary",
  size = "md",
  icon: Icon,
  loading = false,
  className,
  children,
  disabled,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClass(variant, size, className)}
      aria-busy={loading || undefined}
      {...rest}
      {...lock(disabled || loading)}
    >
      {loading ? (
        <LoaderCircle aria-hidden className="size-4 animate-spin" />
      ) : (
        Icon && <Icon aria-hidden className="size-4" />
      )}
      {children}
    </button>
  );
}

export type IconButtonProps = Omit<ComponentProps<"button">, "aria-label" | "children"> & {
  /** Bắt buộc: tên đọc cho trình đọc màn hình, đồng thời là chú thích khi rê chuột. */
  label: string;
  icon: LucideIcon;
  tone?: "default" | "danger";
};

export function IconButton({ label, icon: Icon, tone = "default", className, type = "button", disabled, ...rest }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cx(
        "inline-flex size-9 shrink-0 items-center justify-center rounded-lg transition-colors pointer-coarse:size-11",
        "aria-disabled:cursor-not-allowed aria-disabled:opacity-40",
        tone === "danger" ? "text-danger hover:bg-danger-soft" : "text-muted hover:bg-ink/6 hover:text-ink",
        className,
      )}
      {...rest}
      {...lock(disabled)}
    >
      <Icon aria-hidden className="size-[18px]" />
    </button>
  );
}

export function Badge({ tone, children }: { tone: "ok" | "neutral" | "warn" | "brand" | "danger"; children: ReactNode }) {
  const tones = {
    ok: "bg-ok-soft text-ok",
    neutral: "bg-ink/7 text-muted",
    warn: "bg-warn-soft text-warn",
    brand: "bg-brand-soft text-brand",
    danger: "bg-danger-soft text-danger",
  };
  return (
    <span className={cx("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold", tones[tone])}>
      {children}
    </span>
  );
}

export function Spinner({ label = "Đang tải…" }: { label?: string }) {
  return (
    <p role="status" className="flex items-center justify-center gap-2 p-8 text-muted">
      <LoaderCircle aria-hidden className="size-5 animate-spin" />
      {label}
    </p>
  );
}
