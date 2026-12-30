import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { useRef } from "react";
import type { Profile } from "../../../cv/schema";
import { newId } from "../../editor/model/sections";
import { Button, Field, IconButton, TextInput } from "../../ui";
import { type Errors, withScheme } from "./form";

type Links = Profile["links"];
const MAX_LINKS = 8;

export function LinksField({
  links,
  errors,
  onChange,
}: {
  links: Links;
  errors: Errors;
  /** `reordered`: thứ tự dòng đã đổi, các lỗi gắn theo số thứ tự không còn đúng chỗ. */
  onChange: (links: Links, reordered: boolean) => void;
}) {
  const list = useRef<HTMLUListElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);

  const edit = (index: number, change: Partial<Links[number]>) =>
    onChange(
      links.map((link, i) => (i === index ? { ...link, ...change } : link)),
      false,
    );
  const move = (index: number, by: 1 | -1) => {
    const next = links.toSpliced(index, 1);
    onChange(next.toSpliced(index + by, 0, links[index]), true);
  };
  const add = () => {
    onChange([...links, { id: newId(), label: "", url: "" }], false);
    // Chờ dòng mới được vẽ ra rồi đưa con trỏ vào đó.
    requestAnimationFrame(() => list.current?.querySelector<HTMLInputElement>("li:last-child input")?.focus());
  };
  const remove = (index: number) => {
    onChange(links.toSpliced(index, 1), true);
    // Nút vừa bấm biến mất cùng dòng của nó; không đưa tiêu điểm đi đâu thì người dùng bàn phím phải Tab lại từ đầu trang.
    addButton.current?.focus();
  };

  return (
    <div className="space-y-4">
      {links.length > 0 && (
        <ul ref={list} className="space-y-4">
          {links.map((link, index) => {
            const name = link.label || `liên kết ${index + 1}`;
            return (
              <li key={link.id} className="flex flex-wrap items-start gap-x-3 gap-y-2 sm:flex-nowrap">
                <Field
                  label={`Tên liên kết ${index + 1}`}
                  error={errors[`links.${index}.label`]}
                  className="w-full sm:w-40 sm:shrink-0"
                >
                  {(control) => (
                    <TextInput
                      {...control}
                      maxLength={40}
                      placeholder="GitHub"
                      value={link.label}
                      onChange={(event) => edit(index, { label: event.target.value })}
                    />
                  )}
                </Field>
                <Field
                  label={`Địa chỉ ${index + 1}`}
                  error={errors[`links.${index}.url`]}
                  className="w-full min-w-0 sm:w-auto sm:flex-1"
                >
                  {(control) => (
                    <TextInput
                      {...control}
                      type="url"
                      inputMode="url"
                      autoComplete="off"
                      maxLength={300}
                      placeholder="https://github.com/ten-cua-ban"
                      value={link.url}
                      onChange={(event) => edit(index, { url: event.target.value })}
                      onBlur={() => {
                        const url = withScheme(link.url);
                        if (url !== link.url) edit(index, { url });
                      }}
                    />
                  )}
                </Field>
                <div className="flex sm:pt-6.5">
                  <IconButton
                    label={`Đưa ${name} lên`}
                    icon={ArrowUp}
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  />
                  <IconButton
                    label={`Đưa ${name} xuống`}
                    icon={ArrowDown}
                    disabled={index === links.length - 1}
                    onClick={() => move(index, 1)}
                  />
                  <IconButton label={`Xoá ${name}`} icon={X} tone="danger" onClick={() => remove(index)} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Button ref={addButton} icon={Plus} disabled={links.length >= MAX_LINKS} onClick={add}>
        Thêm liên kết
      </Button>
      {links.length >= MAX_LINKS && <p className="text-sm text-muted">Tối đa {MAX_LINKS} liên kết.</p>}
    </div>
  );
}
