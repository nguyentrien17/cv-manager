import {
  type CvContent,
  type Entry,
  isTwoColumn,
  type Lang,
  type Section,
  type SectionKind,
  sectionSchema,
  type SubEntry,
  type TemplateId,
} from "../../../cv/schema";
import { printableSections } from "../../../cv/render/shared";
import { stripDiacritics } from "../../../cv/text";

/** Không dùng crypto.randomUUID vì hàm đó không có khi mở trang quản trị qua địa chỉ mạng LAN (http). */
export function newId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(9)), (byte) => byte.toString(36).padStart(2, "0")).join("");
}

export type SectionPreset = {
  key: string;
  kind: SectionKind;
  name: string;
  hint: string;
  title: Record<Lang, string>;
};

/** Các lựa chọn của nút "Thêm mục", theo thứ tự thường gặp trong CV. */
export const SECTION_PRESETS: readonly SectionPreset[] = [
  {
    key: "summary",
    kind: "text",
    name: "Đoạn văn",
    hint: "Tóm tắt, mục tiêu nghề nghiệp",
    title: { vi: "Tóm tắt", en: "Summary" },
  },
  {
    key: "skills",
    kind: "skills",
    name: "Kỹ năng",
    hint: "Theo nhóm, ví dụ Backend: Node.js, MySQL",
    title: { vi: "Kỹ năng", en: "Skills" },
  },
  {
    key: "jobs",
    kind: "entries",
    name: "Kinh nghiệm làm việc",
    hint: "Từng công việc, bên trong có thể kèm dự án",
    title: { vi: "Kinh nghiệm làm việc", en: "Work experience" },
  },
  {
    key: "projects",
    kind: "entries",
    name: "Dự án",
    hint: "Dự án cá nhân hoặc đồ án, không thuộc công việc nào",
    title: { vi: "Dự án", en: "Projects" },
  },
  {
    key: "education",
    kind: "entries",
    name: "Học vấn",
    hint: "Trường, ngành học, xếp loại",
    title: { vi: "Học vấn", en: "Education" },
  },
  {
    key: "certificates",
    kind: "entries",
    name: "Chứng chỉ, giải thưởng",
    hint: "Tên, nơi cấp, năm",
    title: { vi: "Chứng chỉ", en: "Certificates" },
  },
  {
    key: "list",
    kind: "list",
    name: "Danh sách",
    hint: "Các dòng gạch đầu dòng: ngoại ngữ, điểm mạnh",
    title: { vi: "Thông tin thêm", en: "Additional information" },
  },
];

const EMPTY_SUB: Omit<SubEntry, "id"> = {
  visible: true,
  title: "",
  subtitle: "",
  period: "",
  link: "",
  tech: "",
  summary: "",
  bullets: [],
};
export const emptyChild = (): SubEntry => ({ ...EMPTY_SUB, id: newId() });
export const emptyEntry = (): Entry => ({ ...EMPTY_SUB, id: newId(), location: "", children: [] });
export const emptyGroup = () => ({ id: newId(), name: "", items: "" });

/** Mục mới có sẵn một dòng trống để gõ ngay. Mẫu hai cột đặt kỹ năng và danh sách ở cột phụ. */
export function createSection(preset: SectionPreset, lang: Lang): Section {
  return sectionSchema.parse({
    id: newId(),
    kind: preset.kind,
    title: preset.title[lang],
    area: isSideKind(preset.kind) ? "side" : "main",
    ...(preset.kind === "entries" && { entries: [emptyEntry()] }),
    ...(preset.kind === "skills" && { groups: [emptyGroup()] }),
  });
}

const isSideKind = (kind: SectionKind) => kind === "skills" || kind === "list";

/**
 * Đổi mẫu. Sang mẫu hai cột mà cột phụ chưa có gì để in thì chuyển kỹ năng và danh sách
 * sang đó, nếu không trang sẽ trống một bên.
 */
export function withTemplate(content: CvContent, template: TemplateId): CvContent {
  const next = { ...content, theme: { ...content.theme, template } };
  if (!isTwoColumn(template) || printableSections(content).some((section) => section.area === "side")) return next;
  return {
    ...next,
    sections: content.sections.map((section) => (isSideKind(section.kind) ? { ...section, area: "side" } : section)),
  };
}

export type EntryLabels = {
  one: string;
  title: string;
  subtitle: string;
  location: string;
  /** Tên của phần lồng bên trong; null thì không gợi ý thêm. */
  child: string | null;
};

const JOB: EntryLabels = {
  one: "công việc",
  title: "Chức danh",
  subtitle: "Công ty",
  location: "Nơi làm việc",
  child: "dự án",
};
export const PROJECT: EntryLabels = {
  one: "dự án",
  title: "Tên dự án",
  subtitle: "Vai trò hoặc quy mô nhóm",
  location: "Nơi thực hiện",
  child: null,
};
const EDUCATION: EntryLabels = {
  one: "trường",
  title: "Tên trường",
  subtitle: "Ngành học, bằng cấp",
  location: "Địa điểm",
  child: null,
};
const CERTIFICATE: EntryLabels = {
  one: "chứng chỉ",
  title: "Tên chứng chỉ, giải thưởng",
  subtitle: "Nơi cấp",
  location: "Địa điểm",
  child: null,
};
const GENERIC: EntryLabels = {
  one: "phần",
  title: "Tiêu đề",
  subtitle: "Dòng phụ",
  location: "Địa điểm",
  child: "phần con",
};

/**
 * Công việc, dự án, học vấn có chung cấu trúc dữ liệu; nhãn ô nhập đoán theo tên mục để
 * người dùng biết gõ gì vào đâu. Đoán sai cũng chỉ là nhãn chung chung hơn.
 */
export function entryLabels(sectionTitle: string): EntryLabels {
  const title = stripDiacritics(sectionTitle).toLowerCase();
  if (/chung chi|chung nhan|giai thuong|khoa hoc|certif|award|course/.test(title)) return CERTIFICATE;
  if (/hoc van|dao tao|bang cap|education|qualification/.test(title)) return EDUCATION;
  if (/kinh nghiem|cong viec|lam viec|experience|employment|career/.test(title)) return JOB;
  if (/du an|do an|san pham|project|portfolio/.test(title)) return PROJECT;
  return GENERIC;
}

export type ParentKey = "sections" | "entries" | "children" | "groups";
type Item = { id: string };

/** Mã này còn nằm đâu đó trong CV không: mục, công việc, dự án con hay nhóm kỹ năng. */
export function hasItem({ sections }: CvContent, id: string): boolean {
  const within = (items: readonly Item[]) => items.some((item) => item.id === id);
  return sections.some(
    (section) =>
      section.id === id ||
      (section.kind === "skills" && within(section.groups)) ||
      (section.kind === "entries" && (within(section.entries) || section.entries.some((entry) => within(entry.children)))),
  );
}

/**
 * Đặt lại một phần vừa xoá vào đúng cha của nó. Tìm cha theo mã chứ không theo thứ tự, vì
 * người dùng có thể đã sắp xếp lại các mục trước khi bấm "Hoàn tác" trên thông báo. Phần đó đã trở lại
 * rồi (vừa bấm Ctrl+Z) thì giữ nguyên, không thêm bản thứ hai trùng mã.
 */
export function insertUnder(content: CvContent, key: ParentKey, parentId: string | null, item: Item, index: number): CvContent {
  if (hasItem(content, item.id)) return content;
  const put = <T extends Item>(list: T[]) => list.toSpliced(index, 0, item as T);
  if (key === "sections") return { ...content, sections: put(content.sections) };
  return {
    ...content,
    sections: content.sections.map((section): Section => {
      if (section.kind === "skills" && key === "groups" && section.id === parentId)
        return { ...section, groups: put(section.groups) };
      if (section.kind !== "entries") return section;
      if (key === "entries" && section.id === parentId) return { ...section, entries: put(section.entries) };
      if (key === "children")
        return {
          ...section,
          entries: section.entries.map((entry) =>
            entry.id === parentId ? { ...entry, children: put(entry.children) } : entry,
          ),
        };
      return section;
    }),
  };
}
