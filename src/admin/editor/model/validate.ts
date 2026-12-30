import type { z } from "zod";
import { type CvInput, cvInputSchema, type CvRecord, slugSchema } from "../../../cv/schema";
import type { FieldError } from "../../../shared/api";
import { getAt } from "./path";

export type TabId = "content" | "design" | "settings" | "versions";

/** Đường dẫn ô nhập kèm câu báo lỗi. */
export type Errors = Readonly<Record<string, string>>;

/** Mỗi dòng gạch đầu dòng là một phần tử trong dữ liệu nhưng cả danh sách chỉ có một ô nhập. */
const LINE_IN_LIST = /^(.+\.(?:bullets|items))\.(\d+)$/;

export function fieldOf(path: string): string {
  return LINE_IN_LIST.exec(path)?.[1] ?? path;
}

/** Câu báo lỗi nói rõ phải làm gì. Câu đã viết sẵn trong schema vẫn được ưu tiên. */
const explain: z.core.ParseContext<z.core.$ZodIssue> = {
  error: (issue) => {
    if (issue.code !== "too_big") return "Nội dung này chưa hợp lệ, hãy sửa lại.";
    if (issue.origin !== "array") return `Dài quá ${issue.maximum} ký tự, hãy rút ngắn lại.`;
    const lines = ["bullets", "items"].includes(String(issue.path?.at(-1)));
    return `Nhiều nhất ${issue.maximum} ${lines ? "dòng" : "phần"}, hãy bỏ bớt.`;
  },
};

/** Địa chỉ công khai có dùng được không; null là được. */
export function slugProblem(slug: string, cvId: string, cvs: readonly CvRecord[]): string | null {
  const result = slugSchema.safeParse(slug, explain);
  if (!result.success) return result.error.issues[0].message;
  const other = cvs.find((cv) => cv.id !== cvId && cv.deletedAt === null && cv.slug === slug);
  return other ? `Địa chỉ này đang dùng cho “${other.title}”. Hãy chọn địa chỉ khác.` : null;
}

/** Kiểm tra cả CV trước khi gửi đi lưu. */
export function checkCv(input: CvInput): { data: CvInput } | { problems: FieldError[] } {
  const result = cvInputSchema.safeParse(input, explain);
  if (result.success) return { data: result.data };
  return {
    problems: result.error.issues.map((issue) => {
      const path = issue.path.join(".");
      const line = LINE_IN_LIST.exec(path)?.[2];
      return { path, message: line === undefined ? issue.message : `Dòng ${Number(line) + 1}: ${issue.message}` };
    }),
  };
}

export type Place = {
  tab: TabId;
  /** Mã các thẻ phải mở ra thì mới thấy ô. */
  cards: string[];
  /** Đường dẫn của ô, trùng với data-path trên màn hình. */
  field: string;
};

const SETTINGS = new Set(["title", "slug", "lang", "status", "groupId", "indexable", "notes"]);

/** Từ đường dẫn của một ô tìm ra thẻ và mục phải mở để thấy ô đó. */
export function locate(input: CvInput, path: string): Place {
  const field = fieldOf(path);
  const keys = field.split(".");
  if (SETTINGS.has(keys[0])) return { tab: "settings", cards: [], field };
  if (keys[1] === "theme" || keys[1] === "show" || keys[3] === "area")
    return { tab: "design", cards: [], field };

  const cards: string[] = [];
  for (const depth of [3, 5, 7]) {
    // "content.sections.0" rồi tới ".entries.1", ".children.2"; nhóm kỹ năng không phải là thẻ.
    if (keys.length < depth || keys[depth - 2] === "groups") break;
    const id = (getAt(input, keys.slice(0, depth).join(".")) as { id?: string } | undefined)?.id;
    if (!id) break;
    cards.push(id);
  }
  return { tab: "content", cards, field };
}
