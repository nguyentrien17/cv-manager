import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  type Modifier,
  MouseSensor,
  TouchSensor,
  type UniqueIdentifier,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { type CSSProperties, type ReactNode, useMemo } from "react";
import { cx } from "../../ui";

const verticalOnly: Modifier = ({ transform }) => ({ ...transform, x: 0 });

const INSTRUCTIONS = {
  draggable: "Nhấn phím cách để nhấc lên, mũi tên lên xuống để đổi chỗ, phím cách lần nữa để đặt xuống, Esc để thôi.",
};

/** Danh sách kéo thả được bằng chuột, ngón tay và bàn phím; mỗi thẻ con gọi `useSortableCard`. */
export function SortableList({
  items,
  nameOf,
  onMove,
  children,
}: {
  items: readonly { id: string }[];
  /** Tên đọc cho trình đọc màn hình khi kéo. */
  nameOf: (index: number) => string;
  onMove: (from: number, to: number) => void;
  children: ReactNode;
}) {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    // Giữ một chút mới bắt đầu kéo, nên vuốt ngang qua tay cầm vẫn cuộn trang như thường.
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  // Danh sách mã chỉ đổi khi thêm, bớt, đổi chỗ; gõ chữ trong một thẻ không làm các thẻ khác vẽ lại.
  const key = items.map((item) => item.id).join(" ");
  const ids = useMemo(() => (key ? key.split(" ") : []), [key]);

  const name = (id: UniqueIdentifier) => nameOf(ids.indexOf(String(id)));
  const place = (id: UniqueIdentifier) => `vị trí ${ids.indexOf(String(id)) + 1} trên ${ids.length}`;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[verticalOnly]}
      accessibility={{
        screenReaderInstructions: INSTRUCTIONS,
        announcements: {
          onDragStart: ({ active }) => `Đã nhấc ${name(active.id)}, đang ở ${place(active.id)}.`,
          onDragOver: ({ active, over }) => (over ? `${name(active.id)} chuyển tới ${place(over.id)}.` : undefined),
          onDragEnd: ({ active, over }) => `Đã đặt ${name(active.id)} ở ${place(over?.id ?? active.id)}.`,
          onDragCancel: ({ active }) => `Đã thôi, ${name(active.id)} giữ nguyên chỗ cũ.`,
        },
      }}
      onDragEnd={({ active, over }: DragEndEvent) => {
        if (over && over.id !== active.id) onMove(ids.indexOf(String(active.id)), ids.indexOf(String(over.id)));
      }}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        {children}
      </SortableContext>
    </DndContext>
  );
}

export function useSortableCard(id: string) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging, isSorting } =
    useSortable({ id, attributes: { roleDescription: "kéo thả được" } });
  const style: CSSProperties = { transform: CSS.Translate.toString(transform), transition };
  return {
    card: { ref: setNodeRef, style },
    handle: { ref: setActivatorNodeRef, ...attributes, ...listeners },
    isDragging,
    /** Đang có một thẻ trong cùng danh sách được kéo. */
    isSorting,
  };
}

export function DragHandle({ label, ...handle }: { label: string } & ReturnType<typeof useSortableCard>["handle"]) {
  return (
    <button
      type="button"
      {...handle}
      aria-label={`Kéo để đổi chỗ ${label}`}
      title="Kéo để đổi chỗ"
      className={cx(
        "flex w-8 shrink-0 cursor-grab touch-manipulation items-center justify-center self-stretch rounded-lg text-muted/70",
        "select-none [-webkit-touch-callout:none] hover:bg-ink/6 hover:text-ink active:cursor-grabbing pointer-coarse:w-11",
      )}
    >
      <GripVertical aria-hidden className="size-[18px]" />
    </button>
  );
}
