import { ArrowDown, ArrowUp, EllipsisVertical, Plus, Trash2 } from "lucide-react";
import type { Section } from "../../../cv/schema";
import { Button, cx, IconButton, Menu, MenuItem } from "../../ui";
import { RichField, TextField } from "../fields";
import { cleanPasted } from "../model/bullets";
import { moveItem } from "../model/path";
import { emptyGroup } from "../model/sections";
import { useStore } from "../state";
import { listActions } from "./Card";
import { ListError } from "./ListError";
import { DragHandle, SortableList, useSortableCard } from "./Sortable";

type Group = Extract<Section, { kind: "skills" }>["groups"][number];

/** Danh sách kỹ năng chép từ nơi khác thường mỗi kỹ năng một dòng, ở đây cần cách nhau bằng dấu phẩy. */
const toCommaList = (text: string) => cleanPasted(text).split("\n").filter(Boolean).join(", ");

const nameOf = (group: Group) => `nhóm “${group.name.trim() || "chưa có tên"}”`;

export function SkillGroups({ groups, path, sectionId }: { groups: Group[]; path: string; sectionId: string }) {
  const store = useStore();
  const add = () => {
    store.edit(path, (list: Group[]) => [...list, emptyGroup()]);
    store.reveal({ tab: "content", cards: [], field: `${path}.${groups.length}.name` }, true);
  };
  return (
    <div data-path={path} className="space-y-2">
      <SortableList
        items={groups}
        nameOf={(index) => nameOf(groups[index])}
        onMove={(from, to) => store.edit(path, (list: Group[]) => moveItem(list, from, to))}
      >
        {groups.map((group, index) => (
          <GroupRow key={group.id} group={group} path={path} sectionId={sectionId} index={index} count={groups.length} />
        ))}
      </SortableList>
      <ListError path={path} />
      <Button size="sm" icon={Plus} onClick={add}>
        Thêm nhóm kỹ năng
      </Button>
    </div>
  );
}

function GroupRow({ group, path, sectionId, index, count }: {
  group: Group;
  path: string;
  sectionId: string;
  index: number;
  count: number;
}) {
  const store = useStore();
  const { card, handle, isDragging } = useSortableCard(group.id);
  const own = `${path}.${index}`;
  const name = nameOf(group);
  const actions = listActions(store, { path, key: "groups", parentId: sectionId }, group, index, name);
  return (
    <div
      {...card}
      data-path={own}
      className={cx(
        "flex items-stretch rounded-xl border border-line-strong/60 bg-surface p-1",
        isDragging && "relative z-10 shadow-lg ring-2 ring-brand/40",
      )}
    >
      <DragHandle label={name} {...handle} />
      <div className="@container min-w-0 flex-1 px-1.5 py-2">
        <div className="grid gap-2.5 @md:grid-cols-[minmax(0,2fr)_minmax(0,5fr)] @md:gap-3">
          <TextField path={`${own}.name`} label="Tên nhóm" value={group.name} placeholder="Backend" />
          <RichField
            path={`${own}.items`}
            label="Kỹ năng, cách nhau bằng dấu phẩy"
            value={group.items}
            rows={1}
            oneLine
            cleanPaste={toCommaList}
            placeholder="Node.js, MySQL, Redis"
          />
        </div>
      </div>
      <Menu trigger={<IconButton label={`Thao tác với ${name}`} icon={EllipsisVertical} className="mt-1" />}>
        <MenuItem icon={ArrowUp} disabled={index === 0} onSelect={() => actions.move(index - 1)}>
          Chuyển lên
        </MenuItem>
        <MenuItem icon={ArrowDown} disabled={index === count - 1} onSelect={() => actions.move(index + 1)}>
          Chuyển xuống
        </MenuItem>
        <MenuItem icon={Trash2} tone="danger" onSelect={actions.remove}>
          Xoá nhóm
        </MenuItem>
      </Menu>
    </div>
  );
}
