import { type CvContent, cvContentSchema, type CvInput, type CvRecord, type Lang } from "../../../cv/schema";
import { slugify } from "../../../cv/text";
import { createSection, SECTION_PRESETS } from "../../editor/model/sections";

/** Giới hạn của `slugSchema`. */
const MIN_SLUG = 3;
const MAX_SLUG = 80;

/** Đường dẫn chưa ai dùng, suy từ tên CV. Tên quá ngắn như "IT" vẫn ra đường dẫn hợp lệ. */
export function uniqueSlug(title: string, taken: string[]): string {
  const used = new Set(taken);
  const slug = slugify(title);
  const base = slug.length >= MIN_SLUG ? slug : slug ? `cv-${slug}` : "cv-moi";
  let candidate = base;
  for (let n = 2; used.has(candidate); n++) {
    const suffix = `-${n}`;
    candidate = base.slice(0, MAX_SLUG - suffix.length).replace(/-+$/, "") + suffix;
  }
  return candidate;
}

/** Những mục gần như CV nào cũng có; mục để trống thì không in ra. */
const STARTING_SECTIONS = ["summary", "skills", "jobs", "education"];

export function blankContent(lang: Lang): CvContent {
  const sections = SECTION_PRESETS.filter((preset) => STARTING_SECTIONS.includes(preset.key));
  return cvContentSchema.parse({ theme: {}, sections: sections.map((preset) => createSection(preset, lang)) });
}

/** CV mới luôn là bản nháp và đứng riêng: chép từ CV khác không biến nó thành bản dịch của CV đó. */
export function newCvInput(options: {
  title: string;
  lang: Lang;
  source: CvRecord | undefined;
  takenSlugs: string[];
}): CvInput {
  const { title, lang, source, takenSlugs } = options;
  return {
    title: title.trim(),
    slug: uniqueSlug(title, takenSlugs),
    lang,
    status: "draft",
    groupId: null,
    indexable: false,
    notes: "",
    content: source?.content ?? blankContent(lang),
  };
}
