import { Plus } from "lucide-react";
import { memo } from "react";
import type { Entry, SubEntry } from "../../../cv/schema";
import { Button } from "../../ui";
import { BulletsField, completeUrl, RichField, TextField } from "../fields";
import { copyChild, copyEntry } from "../model/copy";
import { moveItem } from "../model/path";
import { emptyChild, emptyEntry, type EntryLabels, PROJECT } from "../model/sections";
import { useStore } from "../state";
import { Card } from "./Card";
import { ListError } from "./ListError";
import { SortableList } from "./Sortable";

const nameOf = (entry: SubEntry, labels: EntryLabels) => `${labels.one} “${entry.title.trim() || "chưa có tên"}”`;
const summaryOf = (entry: SubEntry, labels: EntryLabels) =>
  [entry.subtitle, entry.period].map((text) => text.trim()).filter(Boolean).join(" · ") || labels.one;

/** Các công việc, dự án hoặc trường trong một mục. */
export function EntryList({ entries, path, sectionId, labels }: {
  entries: Entry[];
  path: string;
  sectionId: string;
  labels: EntryLabels;
}) {
  const store = useStore();
  const add = () => {
    const entry = emptyEntry();
    store.edit(path, (list: Entry[]) => [...list, entry]);
    store.reveal({ tab: "content", cards: [entry.id], field: `${path}.${entries.length}.title` }, true);
  };
  return (
    <div data-path={path} className="space-y-2">
      <SortableList
        items={entries}
        nameOf={(index) => nameOf(entries[index], labels)}
        onMove={(from, to) => store.edit(path, (list: Entry[]) => moveItem(list, from, to))}
      >
        {entries.map((entry, index) => (
          <EntryCard
            key={entry.id}
            entry={entry}
            path={path}
            sectionId={sectionId}
            index={index}
            count={entries.length}
            labels={labels}
          />
        ))}
      </SortableList>
      <ListError path={path} />
      <Button size="sm" icon={Plus} onClick={add}>
        Thêm {labels.one}
      </Button>
    </div>
  );
}

const EntryCard = memo(function EntryCard({ entry, path, sectionId, index, count, labels }: {
  entry: Entry;
  path: string;
  sectionId: string;
  index: number;
  count: number;
  labels: EntryLabels;
}) {
  const own = `${path}.${index}`;
  return (
    <Card
      item={entry}
      list={{ path, key: "entries", parentId: sectionId }}
      index={index}
      count={count}
      level={3}
      name={nameOf(entry, labels)}
      title={entry.title.trim() || "Chưa có tên"}
      summary={summaryOf(entry, labels)}
      copy={copyEntry}
    >
      <EntryFields entry={entry} path={own} labels={labels} location={entry.location} />
      {(labels.child || entry.children.length > 0) && (
        <ChildList entries={entry.children} path={`${own}.children`} entryId={entry.id} name={labels.child ?? "phần con"} />
      )}
    </Card>
  );
});

function ChildList({ entries, path, entryId, name }: {
  entries: SubEntry[];
  path: string;
  entryId: string;
  name: string;
}) {
  const store = useStore();
  const labels: EntryLabels = { ...PROJECT, one: name };
  const add = () => {
    const child = emptyChild();
    store.edit(path, (list: SubEntry[]) => [...list, child]);
    store.reveal({ tab: "content", cards: [child.id], field: `${path}.${entries.length}.title` }, true);
  };
  return (
    <section data-path={path} aria-label={`Các ${name} bên trong`} className="mt-4 space-y-2 border-t border-line pt-3">
      <SortableList
        items={entries}
        nameOf={(index) => nameOf(entries[index], labels)}
        onMove={(from, to) => store.edit(path, (list: SubEntry[]) => moveItem(list, from, to))}
      >
        {entries.map((child, index) => (
          <Card
            key={child.id}
            item={child}
            list={{ path, key: "children", parentId: entryId }}
            index={index}
            count={entries.length}
            level={4}
            name={nameOf(child, labels)}
            title={child.title.trim() || "Chưa có tên"}
            summary={summaryOf(child, labels)}
            copy={copyChild}
          >
            <EntryFields entry={child} path={`${path}.${index}`} labels={labels} />
          </Card>
        ))}
      </SortableList>
      <ListError path={path} />
      <Button size="sm" icon={Plus} onClick={add}>
        Thêm {name}
      </Button>
    </section>
  );
}

function EntryFields({ entry, path, labels, location }: {
  entry: SubEntry;
  path: string;
  labels: EntryLabels;
  /** Dự án con không có ô địa điểm. */
  location?: string;
}) {
  return (
    <div className="@container">
      <div className="grid gap-x-3 gap-y-3.5 @md:grid-cols-2">
        <TextField path={`${path}.title`} label={labels.title} value={entry.title} />
        <TextField path={`${path}.subtitle`} label={labels.subtitle} value={entry.subtitle} />
        <TextField path={`${path}.period`} label="Thời gian" value={entry.period} placeholder="07/2025 – nay" />
        {location !== undefined && <TextField path={`${path}.location`} label={labels.location} value={location} />}
        <TextField
          path={`${path}.link`}
          label="Liên kết"
          value={entry.link}
          finish={completeUrl}
          inputMode="url"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="https://"
        />
        <TextField
          path={`${path}.tech`}
          label="Công nghệ"
          value={entry.tech}
          className={location === undefined ? undefined : "@md:col-span-2"}
        />
        <RichField
          path={`${path}.summary`}
          label="Mô tả ngắn"
          value={entry.summary}
          rows={2}
          className="@md:col-span-2"
        />
        <BulletsField
          path={`${path}.bullets`}
          label="Các ý chính, mỗi dòng một ý"
          value={entry.bullets}
          rows={4}
          className="@md:col-span-2"
        />
      </div>
    </div>
  );
}
