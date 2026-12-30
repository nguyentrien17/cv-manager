import { z } from "zod";

/**
 * Cấu trúc dữ liệu của một CV.
 *
 * Mỗi CV là một tài liệu độc lập gồm nhiều mục (section). Thông tin cá nhân nằm
 * riêng ở `Profile` và dùng chung cho mọi CV, nên đổi số điện thoại một lần là đủ.
 */

export const LANGS = ["vi", "en"] as const;
export type Lang = (typeof LANGS)[number];

export const TEMPLATES = ["classic", "margin", "timeline", "modern", "sidebar", "solid", "panel", "harvard"] as const;
/** Mẫu có cột phụ; ở các mẫu khác, thiết lập cột của từng mục không có tác dụng. */
export const isTwoColumn = (template: (typeof TEMPLATES)[number]) =>
  template === "sidebar" || template === "solid" || template === "panel";
export type TemplateId = (typeof TEMPLATES)[number];

export const FONTS = ["be-vietnam", "inter", "source-serif"] as const;
export type FontId = (typeof FONTS)[number];

export const DENSITIES = ["compact", "normal", "relaxed"] as const;
export type Density = (typeof DENSITIES)[number];

const id = z.string().min(1).max(64);
const line = (max = 200) => z.string().max(max).default("");
const paragraph = z.string().max(2000).default("");
const bullets = z.array(z.string().max(600)).max(30).default([]);

/** Chỉ nhận http(s) để không chèn được liên kết javascript: vào trang công khai. */
export const safeUrl = z
  .string()
  .max(300)
  .default("")
  .refine((v) => v === "" || /^https?:\/\/[^\s"'<>]+$/i.test(v), "Liên kết phải bắt đầu bằng http:// hoặc https://");

const subEntry = z.object({
  id,
  visible: z.boolean().default(true),
  title: line(),
  subtitle: line(),
  period: line(60),
  link: safeUrl,
  tech: line(300),
  summary: paragraph,
  bullets,
});
export type SubEntry = z.infer<typeof subEntry>;

const entry = subEntry.extend({
  location: line(120),
  children: z.array(subEntry).max(20).default([]),
});
export type Entry = z.infer<typeof entry>;

const sectionBase = {
  id,
  title: line(80),
  visible: z.boolean().default(true),
  /** Chỉ có tác dụng với mẫu hai cột. */
  area: z.enum(["main", "side"]).default("main"),
};

const textSection = z.object({ ...sectionBase, kind: z.literal("text"), text: paragraph });
const skillsSection = z.object({
  ...sectionBase,
  kind: z.literal("skills"),
  groups: z.array(z.object({ id, name: line(80), items: line(400) })).max(20).default([]),
});
const entriesSection = z.object({
  ...sectionBase,
  kind: z.literal("entries"),
  entries: z.array(entry).max(30).default([]),
});
const listSection = z.object({
  ...sectionBase,
  kind: z.literal("list"),
  items: z.array(z.string().max(300)).max(40).default([]),
});

export const sectionSchema = z.discriminatedUnion("kind", [
  textSection,
  skillsSection,
  entriesSection,
  listSection,
]);
export type Section = z.infer<typeof sectionSchema>;
export type SectionKind = Section["kind"];

export const themeSchema = z.object({
  template: z.enum(TEMPLATES).default("classic"),
  accent: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i, "Màu phải ở dạng #rrggbb")
    .default("#0b4fb3"),
  font: z.enum(FONTS).default("be-vietnam"),
  /** Tỷ lệ cỡ chữ so với chuẩn 9.6pt. */
  scale: z.number().min(0.85).max(1.15).default(1),
  density: z.enum(DENSITIES).default("normal"),
});
export type Theme = z.infer<typeof themeSchema>;

export const cvContentSchema = z.object({
  /** Vị trí ứng tuyển, hiện ngay dưới tên. */
  headline: line(120),
  theme: themeSchema,
  show: z
    .object({
      photo: z.boolean().default(true),
      phone: z.boolean().default(true),
      email: z.boolean().default(true),
      address: z.boolean().default(true),
      dob: z.boolean().default(false),
      links: z.boolean().default(true),
    })
    .default({ photo: true, phone: true, email: true, address: true, dob: false, links: true }),
  sections: z.array(sectionSchema).max(30).default([]),
});
export type CvContent = z.infer<typeof cvContentSchema>;
export type ContactField = keyof CvContent["show"];

export const slugSchema = z
  .string()
  .min(3, "Đường dẫn cần ít nhất 3 ký tự")
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Đường dẫn chỉ gồm chữ thường không dấu, số và dấu gạch ngang");

export const cvMetaSchema = z.object({
  title: z.string().trim().min(1, "Tên CV không được để trống").max(120),
  slug: slugSchema,
  lang: z.enum(LANGS),
  status: z.enum(["draft", "published"]),
  /** Các bản dịch của cùng một CV có chung giá trị này. */
  groupId: z.string().max(64).nullable().default(null),
  /** Cho công cụ tìm kiếm lập chỉ mục trang công khai. */
  indexable: z.boolean().default(false),
  /** Ghi chú riêng, không bao giờ xuất hiện ở trang công khai hay PDF. */
  notes: z.string().max(4000).default(""),
});
export type CvMeta = z.infer<typeof cvMetaSchema>;

export const cvInputSchema = cvMetaSchema.extend({ content: cvContentSchema });
export type CvInput = z.infer<typeof cvInputSchema>;

export type CvRecord = CvInput & {
  id: string;
  version: number;
  createdAt: number;
  updatedAt: number;
  /** Khác null nghĩa là đang nằm trong thùng rác. */
  deletedAt: number | null;
};

export const profileSchema = z.object({
  fullName: z.string().trim().min(1, "Họ tên không được để trống").max(80),
  /** Tên dùng cho CV tiếng Anh; để trống thì dùng họ tên ở trên. */
  fullNameEn: line(80),
  email: z.union([z.literal(""), z.email("Email không hợp lệ")]).default(""),
  phone: line(30),
  dob: line(20),
  addressVi: line(160),
  addressEn: line(160),
  links: z.array(z.object({ id, label: line(40), url: safeUrl })).max(8).default([]),
  /** Thông tin chỉ in trong PDF, không hiện trên trang công khai. */
  pdfOnly: z.array(z.enum(["phone", "email", "address", "dob", "photo"])).default(["address", "dob"]),
  photoId: z.string().max(64).nullable().default(null),
});
export type Profile = z.infer<typeof profileSchema>;

export const EMPTY_PROFILE: Profile = profileSchema.parse({ fullName: "Họ và tên" });
