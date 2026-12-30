import type { CvContent, Entry, Section, SubEntry } from "../../../cv/schema";
import { newId } from "./sections";

/** Chép nội dung: mã của mọi phần phải mới, nếu không hai phần cùng mã sẽ bị sửa nhầm lẫn nhau. */

export const copyChild = (child: SubEntry): SubEntry => ({ ...child, id: newId() });
export const copyEntry = (entry: Entry): Entry => ({ ...entry, id: newId(), children: entry.children.map(copyChild) });

export function copySection(section: Section): Section {
  const id = newId();
  switch (section.kind) {
    case "skills":
      return { ...section, id, groups: section.groups.map((group) => ({ ...group, id: newId() })) };
    case "entries":
      return { ...section, id, entries: section.entries.map(copyEntry) };
    default:
      return { ...section, id };
  }
}

/** Mã của các mục được chọn trọn vẹn và của từng phần lẻ (công việc, dự án, trường) bên trong mục. */
export type Picked = ReadonlySet<string>;

const sameTitle = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Mục được chọn cả thì thêm thành mục mới ở cuối. Phần lẻ thì thêm vào mục cùng tên đang có;
 * chưa có mục cùng tên thì tạo mục mới chỉ gồm các phần đã chọn.
 */
export function copyPicked(target: CvContent, source: CvContent, picked: Picked): CvContent {
  let sections = target.sections;
  for (const section of source.sections) {
    if (picked.has(section.id)) {
      sections = [...sections, copySection(section)];
      continue;
    }
    if (section.kind !== "entries") continue;
    const entries = section.entries.filter((entry) => picked.has(entry.id)).map(copyEntry);
    if (entries.length === 0) continue;
    const home = target.sections.findIndex((item) => item.kind === "entries" && sameTitle(item.title, section.title));
    sections =
      home === -1
        ? [...sections, { ...section, id: newId(), entries }]
        : sections.map((item, index) =>
            index === home && item.kind === "entries" ? { ...item, entries: [...item.entries, ...entries] } : item,
          );
  }
  return sections === target.sections ? target : { ...target, sections };
}
