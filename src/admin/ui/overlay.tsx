import { X, type LucideIcon } from "lucide-react";
import { AlertDialog, Dialog, DropdownMenu } from "radix-ui";
import { createContext, type ReactNode, useCallback, useContext, useRef, useState } from "react";
import { Button, IconButton } from "./button";
import { cx } from "./cx";

// Cùng lớp với PANEL, để hộp mở sau (đăng nhập lại, hỏi xác nhận) làm mờ được cả hộp đang mở bên dưới.
const BACKDROP = "fixed inset-0 z-50 bg-ink/45";
// Điện thoại: tấm trượt sát đáy, dễ với tay. Màn hình rộng: hộp ở giữa.
const PANEL =
  "fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col rounded-t-2xl bg-surface shadow-xl focus:outline-none " +
  "sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:max-h-[86dvh] sm:w-[calc(100vw-3rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl";

/**
 * Mở hộp thì chọn nút có `data-first-focus`, không có thì chọn chính hộp đó. Mặc định của Radix là nút đầu tiên;
 * hộp có thể hiện ra lúc đang gõ, khi ấy phím cách hoặc Enter gõ dở sẽ bấm nhầm.
 */
function focusSafely(event: Event) {
  const panel = event.currentTarget as HTMLElement;
  event.preventDefault();
  (panel.querySelector<HTMLElement>("[data-first-focus]") ?? panel).focus();
}

export function Modal({
  open,
  onOpenChange,
  title,
  description,
  size = "md",
  footer,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  size?: "md" | "lg";
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={BACKDROP} />
        <Dialog.Content
          className={cx(PANEL, size === "lg" ? "sm:max-w-3xl" : "sm:max-w-lg")}
          onOpenAutoFocus={focusSafely}
          {...(description ? {} : { "aria-describedby": undefined })}
        >
          <header className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
            <div className="min-w-0">
              <Dialog.Title className="text-lg font-bold">{title}</Dialog.Title>
              {description && <Dialog.Description className="text-sm text-muted">{description}</Dialog.Description>}
            </div>
            <Dialog.Close asChild>
              <IconButton label="Đóng" icon={X} className="-my-1 -mr-2 pointer-coarse:-my-2" />
            </Dialog.Close>
          </header>
          <div className="relative min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
          {footer && (
            <footer className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              {footer}
            </footer>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

type ConfirmOptions = {
  title: string;
  body?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  /** Nơi hỏi đóng hộp lại khi câu hỏi không còn ý nghĩa, ví dụ người dùng đã sang trang khác. */
  signal?: AbortSignal;
};

/** null: đóng hộp mà không chọn gì (phím Esc). */
type Answer = boolean | null;

const ConfirmContext = createContext<((options: ConfirmOptions) => Promise<Answer>) | null>(null);

/** `const confirm = useConfirm(); if (await confirm({ title, confirmLabel, danger: true })) …` */
export function useConfirm() {
  const confirm = useContext(ConfirmContext);
  if (!confirm) throw new Error("useConfirm phải nằm trong ConfirmProvider");
  return confirm;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const [open, setOpen] = useState(false);
  const resolver = useRef<((answer: Answer) => void) | null>(null);

  const settle = useCallback((answer: Answer) => {
    resolver.current?.(answer);
    resolver.current = null;
    setOpen(false);
  }, []);
  const confirm = useCallback((next: ConfirmOptions) => {
    resolver.current?.(null);
    setOptions(next);
    setOpen(true);
    return new Promise<Answer>((resolve) => {
      resolver.current = resolve;
      next.signal?.addEventListener("abort", () => resolver.current === resolve && settle(null));
    });
  }, [settle]);

  return (
    <ConfirmContext value={confirm}>
      {children}
      <AlertDialog.Root open={open} onOpenChange={(next) => !next && settle(null)}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className={BACKDROP} />
          <AlertDialog.Content className={cx(PANEL, "sm:max-w-md")}>
            <div className="relative overflow-y-auto px-5 pt-5">
              <AlertDialog.Title className="text-lg font-bold">{options?.title}</AlertDialog.Title>
              <AlertDialog.Description asChild>
                <div className="mt-2 text-muted">{options?.body}</div>
              </AlertDialog.Description>
            </div>
            <footer className="flex flex-wrap justify-end gap-2 px-5 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              <AlertDialog.Cancel asChild>
                <Button onClick={() => settle(false)}>{options?.cancelLabel ?? "Huỷ"}</Button>
              </AlertDialog.Cancel>
              <Button variant={options?.danger ? "danger" : "primary"} onClick={() => settle(true)}>
                {options?.confirmLabel}
              </Button>
            </footer>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </ConfirmContext>
  );
}

export function Menu({ trigger, children, align = "end" }: { trigger: ReactNode; children: ReactNode; align?: "start" | "end" }) {
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align={align}
          sideOffset={6}
          collisionPadding={12}
          className="z-50 max-h-(--radix-dropdown-menu-content-available-height) min-w-52 max-w-[calc(100vw-1.5rem)] scroll-shadow overflow-y-auto rounded-xl border border-line p-1 shadow-lg"
        >
          {children}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function MenuItem({
  icon: Icon,
  tone = "default",
  disabled,
  hint,
  onSelect,
  children,
}: {
  icon?: LucideIcon;
  tone?: "default" | "danger";
  disabled?: boolean;
  hint?: string;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <DropdownMenu.Item
      disabled={disabled}
      onSelect={onSelect}
      className={cx(
        "flex min-h-9 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[15px] outline-none select-none pointer-coarse:min-h-11",
        "data-highlighted:bg-ink/6 data-disabled:cursor-not-allowed data-disabled:opacity-45",
        tone === "danger" && "text-danger data-highlighted:bg-danger-soft",
      )}
    >
      {Icon && <Icon aria-hidden className="size-4 shrink-0" />}
      <span className="min-w-0">
        {children}
        {hint && <span className="block text-sm text-muted">{hint}</span>}
      </span>
    </DropdownMenu.Item>
  );
}

export function MenuSeparator() {
  return <DropdownMenu.Separator className="my-1 h-px bg-line" />;
}
