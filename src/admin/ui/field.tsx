import { Switch as RadixSwitch } from "radix-ui";
import { type ComponentProps, type ReactNode, useId } from "react";
import { cx } from "./cx";

export type ControlProps = { id: string; "aria-describedby"?: string; "aria-invalid"?: true };

/**
 * Nhãn + ô nhập + gợi ý + lỗi, nối sẵn cho trình đọc màn hình.
 *
 *   <Field label="Tên CV" error={errors.title}>
 *     {(control) => <TextInput {...control} value={…} onChange={…} />}
 *   </Field>
 */
export function Field({
  label,
  hint,
  error,
  hideLabel = false,
  className,
  children,
}: {
  label: string;
  hint?: ReactNode;
  error?: string;
  hideLabel?: boolean;
  className?: string;
  children: (control: ControlProps) => ReactNode;
}) {
  const id = useId();
  const noteId = `${id}-note`;
  const note = error ?? hint;
  return (
    <div className={cx("min-w-0", className)}>
      <label htmlFor={id} className={hideLabel ? "sr-only" : "mb-1 block text-sm font-semibold"}>
        {label}
      </label>
      {children({ id, "aria-describedby": note ? noteId : undefined, "aria-invalid": error ? true : undefined })}
      {note && (
        <p id={noteId} className={cx("mt-1 text-sm", error ? "text-danger" : "text-muted")}>
          {note}
        </p>
      )}
    </div>
  );
}

// Cỡ chữ 16px trên màn hình cảm ứng để iOS không tự phóng to khi chạm vào ô nhập.
const CONTROL =
  "w-full min-w-0 rounded-lg border border-line-strong bg-surface px-3 text-[15px] text-ink placeholder:text-muted/80 " +
  "pointer-coarse:text-base disabled:bg-canvas disabled:text-muted aria-invalid:border-danger " +
  "focus:border-brand focus:outline-2 focus:outline-offset-0 focus:outline-brand/35";

export function TextInput({ className, ...rest }: ComponentProps<"input">) {
  return <input type="text" className={cx(CONTROL, "h-10 pointer-coarse:h-11", className)} {...rest} />;
}

/** Tự cao theo nội dung ở trình duyệt hỗ trợ field-sizing; nơi khác dùng `rows` và thanh cuộn. */
export function TextArea({ className, rows = 3, ...rest }: ComponentProps<"textarea">) {
  return (
    <textarea
      rows={rows}
      className={cx(CONTROL, "field-sizing-content resize-y py-2 leading-relaxed", className)}
      style={{ minHeight: `${rows * 1.625 + 1.1}em` }}
      {...rest}
    />
  );
}

export function Select({ className, children, ...rest }: ComponentProps<"select">) {
  return (
    <select className={cx(CONTROL, "h-10 pr-8 pointer-coarse:h-11", className)} {...rest}>
      {children}
    </select>
  );
}

export function Switch({
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  hint?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex min-h-10 items-start justify-between gap-4 py-1.5">
      <div className="min-w-0">
        <label htmlFor={id} className="block font-medium">
          {label}
        </label>
        {hint && (
          <p id={`${id}-hint`} className="text-sm text-muted">
            {hint}
          </p>
        )}
      </div>
      {/* Công tắc chỉ cao 24px, nên màn hình cảm ứng có thêm vùng bấm vô hình cho đủ 44px. */}
      <RadixSwitch.Root
        id={id}
        checked={checked}
        onCheckedChange={onChange}
        disabled={disabled}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className="relative mt-0.5 h-6 w-11 shrink-0 rounded-full bg-line-strong transition-colors data-[state=checked]:bg-brand disabled:opacity-50 pointer-coarse:before:absolute pointer-coarse:before:inset-x-0 pointer-coarse:before:-inset-y-2.5 pointer-coarse:before:content-['']"
      >
        <RadixSwitch.Thumb className="block size-5 translate-x-0.5 rounded-full bg-white shadow-sm transition-transform data-[state=checked]:translate-x-[22px]" />
      </RadixSwitch.Root>
    </div>
  );
}

/** Chọn một trong vài lựa chọn ngắn. Dùng radio thật nên bàn phím hoạt động sẵn. */
export function Segmented<T extends string>({
  legend,
  value,
  options,
  onChange,
  hideLegend = false,
}: {
  legend: string;
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (value: T) => void;
  hideLegend?: boolean;
}) {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className={hideLegend ? "sr-only" : "mb-1 text-sm font-semibold"}>{legend}</legend>
      <div className="flex w-full rounded-lg bg-ink/7 p-0.5">
        {options.map((option) => (
          <label
            key={option.value}
            className={cx(
              "flex min-h-9 min-w-0 flex-1 items-center justify-center rounded-[7px] px-3 text-center text-sm font-semibold transition-colors pointer-coarse:min-h-11",
              "has-focus-visible:outline-2 has-focus-visible:outline-brand",
              option.value === value ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
