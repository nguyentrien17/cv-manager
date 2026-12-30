import { Bold } from "lucide-react";
import { type ComponentProps, type ReactNode, type SyntheticEvent, useRef } from "react";
import { Field, TextArea, TextInput } from "../ui";
import { longBullets, MANY_BULLETS } from "./model/advice";
import { toggleBold } from "./model/bold";
import { bulletsToText, cleanPasted, textToBullets, tidyBullets } from "./model/bullets";
import { isTyping } from "./model/history";
import { useEditor, useStore } from "./state";

/** Các ô nhập nối thẳng vào một đường dẫn trong CV: tự lưu bước hoàn tác, tự hiện lỗi của ô đó. */

type Bound = {
  path: string;
  label: string;
  hint?: ReactNode;
  hideLabel?: boolean;
  className?: string;
};

const inputTypeOf = (event: SyntheticEvent) => (event.nativeEvent as InputEvent).inputType as string | undefined;

/** Chuyển sang cửa sổ khác cũng làm ô mất tiêu điểm, nhưng khi đó người dùng sẽ quay lại gõ tiếp. */
const isLeaving = (event: SyntheticEvent) => document.activeElement !== event.currentTarget;

export function TextField({
  path,
  label,
  value,
  hint,
  hideLabel,
  className,
  problem,
  finish,
  ...input
}: Bound & {
  value: string;
  /** Lỗi tính ngay khi gõ, được ưu tiên hơn lỗi của lần lưu trước. */
  problem?: string;
  /** Chỉnh lại giá trị khi rời ô, ví dụ thêm https:// vào liên kết. */
  finish?: (value: string) => string;
} & Omit<ComponentProps<"input">, "value" | "onChange" | "onBlur">) {
  const store = useStore();
  const rejected = useEditor((state) => state.errors[path]);
  return (
    <Field label={label} hint={hint} error={problem ?? rejected} hideLabel={hideLabel} className={className}>
      {(control) => (
        <TextInput
          {...input}
          {...control}
          data-path={path}
          value={value}
          onChange={(event) =>
            store.set(path, event.target.value, isTyping(inputTypeOf(event), value, event.target.value))
          }
          onBlur={(event) => {
            const next = finish && isLeaving(event) ? finish(value) : value;
            if (next !== value) store.set(path, next, true);
          }}
        />
      )}
    </Field>
  );
}

/** "github.com/abc" thành "https://github.com/abc"; thứ không giống địa chỉ web thì để nguyên cho báo lỗi. */
export function completeUrl(value: string): string {
  const url = value.trim();
  return /^[\p{L}\d-]+(\.[\p{L}\d-]+)+(:\d+)?([/?#]\S*)?$/u.test(url) ? `https://${url}` : url;
}

/** Thay chữ trong ô rồi báo cho React như một lần nhập thật, để chỉ có một đường cập nhật duy nhất. */
function replaceText(area: HTMLTextAreaElement, text: string, start: number, end: number, inputType: string) {
  area.setRangeText(text, 0, area.value.length);
  area.setSelectionRange(start, end);
  area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType }));
}

type RichProps = Bound & {
  value: string;
  rows?: number;
  placeholder?: string;
  /** Chuyển chữ trong ô thành giá trị lưu; mặc định lưu nguyên chuỗi. */
  toValue?: (text: string) => unknown;
  /** Dọn chữ được dán; `before` và `after` là phần chữ quanh con trỏ trên cùng dòng. */
  cleanPaste?: (text: string, before: string, after: string) => string;
  onLeave?: () => void;
  /** Ô chỉ có một dòng ý, tự xuống dòng khi dài: chặn phím Enter. */
  oneLine?: boolean;
};

/** Ô nhiều dòng có chữ đậm: Ctrl/Cmd+B hoặc nút B hiện ra khi đang ở trong ô. */
export function RichField({
  path,
  label,
  value,
  hint,
  hideLabel,
  className,
  rows,
  placeholder,
  toValue = (text) => text,
  cleanPaste,
  onLeave,
  oneLine = false,
}: RichProps) {
  const store = useStore();
  const error = useEditor((state) => state.errors[path]);
  const area = useRef<HTMLTextAreaElement>(null);

  const bold = () => {
    const element = area.current;
    const next = element && toggleBold(element.value, element.selectionStart, element.selectionEnd);
    if (next) replaceText(element, next.text, next.start, next.end, "formatBold");
  };

  return (
    <div className={`group/rich relative min-w-0 ${className ?? ""}`}>
      <Field label={label} hint={hint} error={error} hideLabel={hideLabel}>
        {(control) => (
          <TextArea
            {...control}
            ref={area}
            rows={rows}
            placeholder={placeholder}
            data-path={path}
            value={value}
            onChange={(event) =>
              store.set(path, toValue(event.target.value), isTyping(inputTypeOf(event), value, event.target.value))
            }
            onKeyDown={(event) => {
              if (event.key.toLowerCase() === "b" && (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey) {
                event.preventDefault();
                bold();
              } else if (oneLine && event.key === "Enter" && !event.nativeEvent.isComposing) event.preventDefault();
            }}
            onPaste={(event) => {
              if (!cleanPaste) return;
              const element = event.currentTarget;
              const { value: text, selectionStart: start, selectionEnd: end } = element;
              const pasted = event.clipboardData.getData("text/plain");
              const clean = cleanPaste(
                pasted,
                text.slice(text.lastIndexOf("\n", start - 1) + 1, start),
                text.slice(end).split("\n", 1)[0],
              );
              if (clean === pasted) return;
              event.preventDefault();
              const caret = start + clean.length;
              replaceText(element, text.slice(0, start) + clean + text.slice(end), caret, caret, "insertFromPaste");
            }}
            onBlur={(event) => {
              if (isLeaving(event)) onLeave?.();
            }}
          />
        )}
      </Field>
      <button
        type="button"
        tabIndex={-1}
        aria-label="In đậm chữ đang chọn"
        title="In đậm chữ đang chọn (Ctrl+B)"
        // Giữ nguyên vùng chọn trong ô khi bấm nút.
        onMouseDown={(event) => event.preventDefault()}
        onClick={bold}
        className="invisible absolute -top-1 right-0 flex h-7 w-8 items-center justify-center rounded-md text-muted group-focus-within/rich:visible hover:bg-ink/6 hover:text-ink pointer-coarse:-top-4 pointer-coarse:size-11"
      >
        <Bold aria-hidden className="size-4" />
      </button>
    </div>
  );
}

/** Mỗi dòng một ý. Dán từ Word hay báo cáo thì ký hiệu đầu dòng được bỏ đi. */
export function BulletsField({
  path,
  value,
  advise = true,
  ...rest
}: Omit<RichProps, "value" | "toValue" | "cleanPaste" | "onLeave" | "hint"> & {
  value: string[];
  /** Nhắc khi ý quá dài hoặc quá nhiều ý. */
  advise?: boolean;
}) {
  const store = useStore();
  const long = longBullets(value);
  const count = value.filter((line) => line.trim()).length;
  const crowded = count > MANY_BULLETS;

  const selectLine = (index: number) => {
    const area = document.querySelector<HTMLTextAreaElement>(`textarea[data-path="${path}"]`);
    if (!area) return;
    const start = value.slice(0, index).reduce((total, line) => total + line.length + 1, 0);
    area.focus();
    area.setSelectionRange(start, start + value[index].length);
  };

  return (
    <RichField
      {...rest}
      path={path}
      value={bulletsToText(value)}
      toValue={textToBullets}
      cleanPaste={cleanPasted}
      onLeave={() => store.edit(path, tidyBullets, true)}
      hint={
        advise && (long.length > 0 || crowded) ? (
          <span className="block text-warn">
            {crowded && `Đang có ${count} ý, nên giữ tối đa ${MANY_BULLETS} ý quan trọng nhất. `}
            {long.length > 0 && (
              <>
                Dài hơn 2 dòng in, nên rút gọn:{" "}
                {long.map((index) => (
                  <button
                    key={index}
                    type="button"
                    onClick={() => selectLine(index)}
                    className="mr-1 inline-flex min-h-6 min-w-6 items-center justify-center px-1 font-semibold underline underline-offset-2 pointer-coarse:min-h-11 pointer-coarse:min-w-11"
                  >
                    ý {index + 1}
                  </button>
                ))}
              </>
            )}
          </span>
        ) : undefined
      }
    />
  );
}
