import type { CvInput, Entry, Section, SubEntry } from "../../../cv/schema";
import { slugify } from "../../../cv/text";
import { tidyBullets } from "./bullets";

/** So sánh theo giá trị, không phụ thuộc thứ tự khoá (bản từ máy chủ có thể xếp khác). */
export function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every((key) => key in b && sameValue((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]));
}

const tidyEntry = <T extends SubEntry>(entry: T): T => ({
  ...entry,
  link: entry.link.trim(),
  bullets: tidyBullets(entry.bullets),
});

function tidySection(section: Section): Section {
  switch (section.kind) {
    case "list":
      return { ...section, items: tidyBullets(section.items) };
    case "entries":
      return {
        ...section,
        entries: section.entries.map((entry): Entry => ({ ...tidyEntry(entry), children: entry.children.map(tidyEntry) })),
      };
    default:
      return section;
  }
}

/** Bản đem đi lưu: bỏ dòng trống và dấu cách thừa còn lại trong lúc gõ, đưa địa chỉ về dạng không dấu. */
export function tidyCv(input: CvInput): CvInput {
  return {
    ...input,
    title: input.title.trim(),
    slug: slugify(input.slug),
    content: { ...input.content, sections: input.content.sections.map(tidySection) },
  };
}

/** Hai bản lưu ra có giống nhau không. */
export function sameCv(a: CvInput, b: CvInput): boolean {
  return a === b || sameValue(tidyCv(a), tidyCv(b));
}
