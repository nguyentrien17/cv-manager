import { Check } from "lucide-react";
import { useId } from "react";
import { readableAccent, textOn } from "../../../cv/color";
import { cx } from "../../ui";
import { useStore } from "../state";
import { ACCENTS } from "./labels";

const PATH = "content.theme.accent";

export function AccentPicker({ value }: { value: string }) {
  const store = useStore();
  const name = useId();
  const custom = !ACCENTS.some((accent) => accent.color === value.toLowerCase());
  const swatch = "relative flex size-9 items-center justify-center rounded-full ring-offset-2 pointer-coarse:size-11";
  return (
    <fieldset data-path={PATH}>
      <legend className="sr-only">Màu nhấn</legend>
      <div className="flex flex-wrap items-center gap-2.5">
        {ACCENTS.map((accent) => {
          const checked = accent.color === value.toLowerCase();
          return (
            <label
              key={accent.color}
              title={accent.name}
              style={{ background: accent.color }}
              className={cx(swatch, "has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-brand", checked && "ring-2 ring-ink/50")}
            >
              <input
                type="radio"
                name={name}
                checked={checked}
                onChange={() => store.set(PATH, accent.color)}
                aria-label={accent.name}
                className="sr-only"
              />
              {checked && <Check aria-hidden className="size-4 text-white" />}
            </label>
          );
        })}
        <label
          className={cx(
            "flex min-h-9 cursor-pointer items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-sm font-semibold pointer-coarse:min-h-11",
            "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand",
            custom ? "border-ink/50" : "border-line-strong hover:bg-ink/4",
          )}
        >
          <span className="flex size-7 items-center justify-center rounded-full border border-line-strong" style={{ background: value }}>
            {custom && <Check aria-hidden className="size-4" style={{ color: textOn(value) }} />}
          </span>
          Màu khác
          {/* Kéo trong bảng màu bắn ra rất nhiều thay đổi, gộp như đang gõ. */}
          <input
            type="color"
            value={value}
            onChange={(event) => store.set(PATH, event.target.value, true)}
            className="sr-only"
          />
        </label>
      </div>
      {readableAccent(value) !== value.toLowerCase() && (
        <p className="mt-2 text-sm text-muted">Màu này nhạt nên phần chữ được tự làm đậm hơn để vẫn đọc rõ.</p>
      )}
    </fieldset>
  );
}
