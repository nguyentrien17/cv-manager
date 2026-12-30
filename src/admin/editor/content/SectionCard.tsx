import { TextCursorInput } from "lucide-react";
import { memo } from "react";
import type { Section } from "../../../cv/schema";
import { MenuItem } from "../../ui";
import { BulletsField, RichField, TextField } from "../fields";
import { copySection } from "../model/copy";
import { entryLabels } from "../model/sections";
import { useStore } from "../state";
import { Card } from "./Card";
import { EntryList } from "./EntryCard";
import { SkillGroups } from "./SkillGroups";

export const sectionName = (section: Section) => `mục “${section.title.trim() || "chưa đặt tên"}”`;

function summaryOf(section: Section): string {
  switch (section.kind) {
    case "text":
      return section.text.trim() ? section.text.replace(/\*\*/g, "").trim() : "Đoạn văn, chưa có nội dung";
    case "skills":
      return `${section.groups.length} nhóm kỹ năng`;
    case "entries":
      return `${section.entries.length} ${entryLabels(section.title).one}`;
    case "list":
      return `${section.items.filter((item) => item.trim()).length} dòng`;
  }
}

/** Bọc memo để gõ trong một mục không vẽ lại các mục còn lại. */
export const SectionCard = memo(function SectionCard({ section, index, count, twoColumns }: {
  section: Section;
  index: number;
  count: number;
  twoColumns: boolean;
}) {
  const store = useStore();
  const path = `content.sections.${index}`;
  const column = twoColumns ? (section.area === "side" ? "Cột phụ · " : "Cột chính · ") : "";
  return (
    <Card
      item={section}
      list={{ path: "content.sections", key: "sections", parentId: null }}
      index={index}
      count={count}
      level={2}
      name={sectionName(section)}
      title={section.title.trim() || "Chưa đặt tên"}
      summary={column + summaryOf(section)}
      copy={copySection}
      extraItems={
        <MenuItem
          icon={TextCursorInput}
          onSelect={() => store.reveal({ tab: "content", cards: [section.id], field: `${path}.title` }, true)}
        >
          Đổi tên
        </MenuItem>
      }
    >
      <div className="space-y-3.5">
        <TextField path={`${path}.title`} label="Tên mục" value={section.title} />
        <SectionBody section={section} path={path} />
      </div>
    </Card>
  );
});

function SectionBody({ section, path }: { section: Section; path: string }) {
  switch (section.kind) {
    case "text":
      return <RichField path={`${path}.text`} label="Nội dung" value={section.text} rows={4} />;
    case "skills":
      return <SkillGroups groups={section.groups} path={`${path}.groups`} sectionId={section.id} />;
    case "list":
      return (
        <BulletsField
          path={`${path}.items`}
          label="Nội dung, mỗi dòng một ý"
          value={section.items}
          rows={4}
          advise={false}
        />
      );
    case "entries":
      return (
        <EntryList
          entries={section.entries}
          path={`${path}.entries`}
          sectionId={section.id}
          labels={entryLabels(section.title)}
        />
      );
  }
}
