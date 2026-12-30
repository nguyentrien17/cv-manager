import { ArrowDown, ArrowUp, ChevronRight, Copy, EllipsisVertical, Eye, EyeOff, Trash2 } from "lucide-react";
import { type ReactNode, useId } from "react";
import { toast } from "sonner";
import type { CvContent } from "../../../cv/schema";
import { cx, IconButton, Menu, MenuItem, MenuSeparator } from "../../ui";
import { moveItem } from "../model/path";
import { hasItem, insertUnder, type ParentKey } from "../model/sections";
import type { EditorStore } from "../model/store";
import { useEditor, useStore } from "../state";
import { BESIDE_FORM, toastAction } from "../toasts";
import { DragHandle, useSortableCard } from "./Sortable";

/** Danh sách chứa thẻ: đường dẫn để sửa, và cha theo mã để đặt lại đúng chỗ sau khi xoá. */
export type ListRef = { path: string; key: ParentKey; parentId: string | null };

type Item = { id: string };

/** Các thao tác chung của mục, công việc, dự án con và nhóm kỹ năng. */
export function listActions<T extends Item>(store: EditorStore, list: ListRef, item: T, index: number, name: string) {
  const change = (update: (items: T[]) => T[]) => store.edit<T[]>(list.path, update);
  return {
    move: (to: number) => change((items) => moveItem(items, index, to)),
    duplicate: (copy: (item: T) => T) => {
      const next = copy(item);
      change((items) => items.toSpliced(index + 1, 0, next));
      store.toggleCard(next.id, true);
    },
    remove: () => {
      change((items) => items.toSpliced(index, 1));
      // Phần đã xoá trở lại bằng Ctrl+Z thì nút hoàn tác trong thông báo hết tác dụng, nên đóng luôn.
      const stop = store.subscribe(() => hasItem(store.input.content, item.id) && toast.dismiss(id));
      const id = toast(`Đã xoá ${name}`, {
        ...BESIDE_FORM,
        onDismiss: stop,
        onAutoClose: stop,
        action: toastAction("Hoàn tác", () =>
          store.edit("content", (content: CvContent) => insertUnder(content, list.key, list.parentId, item, index)),
        ),
      });
    },
  };
}

/** Thẻ gập mở được, dùng cho mục, cho từng công việc và cho dự án nằm trong công việc. */
export function Card<T extends Item & { visible: boolean }>({
  item,
  list,
  index,
  count,
  level,
  name,
  title,
  summary,
  copy,
  extraItems,
  children,
}: {
  item: T;
  list: ListRef;
  index: number;
  count: number;
  level: 2 | 3 | 4;
  /** Tên đầy đủ trong câu, ví dụ: mục “Kỹ năng”. */
  name: string;
  title: ReactNode;
  summary: string;
  copy: (item: T) => T;
  extraItems?: ReactNode;
  children: ReactNode;
}) {
  const store = useStore();
  const open = useEditor((state) => state.openCards.has(item.id));
  const { card, handle, isDragging, isSorting } = useSortableCard(item.id);
  const bodyId = useId();
  const path = `${list.path}.${index}`;
  const actions = listActions(store, list, item, index, name);
  const setVisible = () => store.set(`${path}.visible`, !item.visible);
  // Đang kéo thì thu gọn cả danh sách: kéo qua một thẻ dài cả màn hình rất vất vả.
  const expanded = open && !isSorting;
  const Heading = `h${level}` as const;

  return (
    <article
      {...card}
      data-path={path}
      className={cx(
        "scroll-mt-16 rounded-xl border bg-surface",
        level === 2 ? "border-line" : "border-line-strong/60",
        isDragging && "relative z-10 shadow-lg ring-2 ring-brand/40",
      )}
    >
      <div className="flex min-h-12 items-center p-1">
        <DragHandle label={name} {...handle} />
        <Heading className="min-w-0 flex-1 self-stretch">
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={expanded ? bodyId : undefined}
            onClick={() => store.toggleCard(item.id)}
            className="flex size-full min-h-10 items-center gap-2 rounded-lg px-1.5 py-1 text-left hover:bg-ink/4 pointer-coarse:min-h-11"
          >
            <ChevronRight
              aria-hidden
              className={cx("size-4 shrink-0 text-muted transition-transform", expanded && "rotate-90")}
            />
            <span className={cx("min-w-0 flex-1", !item.visible && "opacity-60")}>
              <span className={cx("block truncate", level === 2 ? "font-bold" : "font-semibold")}>{title}</span>
              <span className="block truncate text-sm text-muted">{item.visible ? summary : `Đang ẩn · ${summary}`}</span>
            </span>
          </button>
        </Heading>
        <IconButton
          label={item.visible ? `Ẩn ${name} khỏi CV` : `Hiện lại ${name}`}
          icon={item.visible ? Eye : EyeOff}
          onClick={setVisible}
          className="max-[400px]:hidden"
        />
        <Menu trigger={<IconButton label={`Thao tác với ${name}`} icon={EllipsisVertical} />}>
          <MenuItem icon={ArrowUp} disabled={index === 0} onSelect={() => actions.move(index - 1)}>
            Chuyển lên
          </MenuItem>
          <MenuItem icon={ArrowDown} disabled={index === count - 1} onSelect={() => actions.move(index + 1)}>
            Chuyển xuống
          </MenuItem>
          <MenuItem icon={item.visible ? EyeOff : Eye} onSelect={setVisible}>
            {item.visible ? "Ẩn khỏi CV" : "Hiện lại trong CV"}
          </MenuItem>
          {extraItems}
          <MenuItem icon={Copy} onSelect={() => actions.duplicate(copy)}>
            Nhân đôi
          </MenuItem>
          <MenuSeparator />
          <MenuItem icon={Trash2} tone="danger" onSelect={actions.remove}>
            Xoá
          </MenuItem>
        </Menu>
      </div>
      {expanded && (
        <div id={bodyId} className="border-t border-line px-3 pt-3 pb-4 sm:px-4">
          {children}
        </div>
      )}
    </article>
  );
}
