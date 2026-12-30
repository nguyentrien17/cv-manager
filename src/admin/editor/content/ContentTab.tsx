import { Link } from "@tanstack/react-router";
import { CopyPlus, Plus } from "lucide-react";
import { useState } from "react";
import { isTwoColumn, type Section } from "../../../cv/schema";
import { Button, Menu, MenuItem } from "../../ui";
import { TextField } from "../fields";
import { moveItem } from "../model/path";
import { createSection, SECTION_PRESETS, type SectionPreset } from "../model/sections";
import { useEditor, useStore } from "../state";
import { BoldTip } from "./BoldTip";
import { CopyDialog } from "./CopyDialog";
import { ListError } from "./ListError";
import { SectionCard, sectionName } from "./SectionCard";
import { SortableList } from "./Sortable";

const PATH = "content.sections";

export function ContentTab({ cvId }: { cvId: string }) {
  const store = useStore();
  const headline = useEditor((state) => state.history.present.content.headline);
  const sections = useEditor((state) => state.history.present.content.sections);
  const twoColumns = useEditor((state) => isTwoColumn(state.history.present.content.theme.template));
  const published = useEditor((state) => state.base.input.status === "published");
  const [copying, setCopying] = useState(false);

  return (
    <div className="space-y-5">
      {/* Màn hình rộng có câu này ngay cạnh nút Lưu. */}
      {published && (
        <p className="text-sm text-muted min-[1200px]:hidden">CV đang công khai: bấm Lưu là trang công khai đổi ngay.</p>
      )}
      <TextField
        path="content.headline"
        label="Vị trí ứng tuyển"
        value={headline}
        placeholder="Lập trình viên Web"
        hint={
          <>
            Hiện ngay dưới họ tên. Họ tên, ảnh và liên hệ sửa ở{" "}
            <Link to="/profile" className="font-semibold text-brand underline underline-offset-2">
              Thông tin cá nhân
            </Link>
            .
          </>
        }
      />
      <section data-path={PATH} aria-labelledby="cac-muc" className="space-y-2.5">
        <h2 id="cac-muc" className="font-bold">
          Các mục trong CV
        </h2>
        <BoldTip />
        {sections.length === 0 && (
          <p className="rounded-xl border border-dashed border-line-strong p-5 text-center text-muted">
            CV chưa có mục nào. Bấm “Thêm mục” để bắt đầu, hoặc chép từ một CV khác.
          </p>
        )}
        <SortableList
          items={sections}
          nameOf={(index) => sectionName(sections[index])}
          onMove={(from, to) => store.edit(PATH, (list: Section[]) => moveItem(list, from, to))}
        >
          {sections.map((section, index) => (
            <SectionCard
              key={section.id}
              section={section}
              index={index}
              count={sections.length}
              twoColumns={twoColumns}
            />
          ))}
        </SortableList>
        <ListError path={PATH} />
        <div className="flex flex-wrap gap-2 pt-1">
          <AddSectionButton index={sections.length} />
          <Button icon={CopyPlus} onClick={() => setCopying(true)}>
            Chép từ CV khác
          </Button>
        </div>
      </section>
      <CopyDialog cvId={cvId} open={copying} onOpenChange={setCopying} />
    </div>
  );
}

/** Ô đầu tiên người dùng muốn gõ sau khi thêm mục; tên mục đã có sẵn nên bỏ qua. */
function firstField(section: Section): { cards: string[]; field: string } {
  switch (section.kind) {
    case "text":
      return { cards: [], field: "text" };
    case "skills":
      return { cards: [], field: "groups.0.name" };
    case "list":
      return { cards: [], field: "items" };
    case "entries":
      return { cards: section.entries.map((entry) => entry.id), field: "entries.0.title" };
  }
}

function AddSectionButton({ index }: { index: number }) {
  const store = useStore();
  const lang = useEditor((state) => state.history.present.lang);
  const add = (preset: SectionPreset) => {
    const section = createSection(preset, lang);
    const { cards, field } = firstField(section);
    store.edit(PATH, (list: Section[]) => [...list, section]);
    store.reveal({ tab: "content", cards: [section.id, ...cards], field: `${PATH}.${index}.${field}` }, true);
  };
  return (
    <Menu align="start" trigger={<Button icon={Plus}>Thêm mục</Button>}>
      {SECTION_PRESETS.map((preset) => (
        <MenuItem key={preset.key} hint={preset.hint} onSelect={() => add(preset)}>
          <span className="font-semibold">{preset.name}</span>
        </MenuItem>
      ))}
    </Menu>
  );
}
