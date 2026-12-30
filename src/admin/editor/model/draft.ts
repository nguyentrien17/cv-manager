import { type CvInput, cvInputSchema } from "../../../cv/schema";

/**
 * Bản nháp trên máy (localStorage), phòng khi trình duyệt tắt đột ngột trước lúc bấm Lưu.
 * Chỉ là lưới an toàn: mọi lỗi của bộ nhớ trình duyệt đều bỏ qua, không làm phiền người dùng.
 */

export type Draft = {
  /** Phiên bản trên máy chủ mà phần sửa này dựa vào. */
  baseVersion: number;
  savedAt: number;
  input: CvInput;
};

export type DraftBox = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const keyOf = (cvId: string) => `cv-manager:draft:${cvId}`;

export function writeDraft(box: DraftBox, cvId: string, draft: Draft): void {
  try {
    box.setItem(keyOf(cvId), JSON.stringify(draft));
  } catch {
    // Bộ nhớ đầy hoặc bị chặn: người dùng vẫn còn nút Lưu và lời nhắc khi rời trang.
  }
}

export function dropDraft(box: DraftBox, cvId: string): void {
  try {
    box.removeItem(keyOf(cvId));
  } catch {
    // Như trên.
  }
}

/** Lỗi do người dùng gõ dở (quá dài, địa chỉ chưa đúng…), khác với dữ liệu hỏng. */
const UNFINISHED = new Set(["too_big", "too_small", "invalid_format", "custom"]);

export function readDraft(box: DraftBox, cvId: string): Draft | null {
  try {
    const raw = JSON.parse(box.getItem(keyOf(cvId)) ?? "null") as Draft | null;
    if (!raw || typeof raw.baseVersion !== "number" || typeof raw.savedAt !== "number") return null;
    const parsed = cvInputSchema.safeParse(raw.input);
    if (parsed.success) return { ...raw, input: parsed.data };
    // Bản đang gõ dở vẫn phải lấy lại được dù chưa đủ điều kiện để lưu.
    return parsed.error.issues.every((issue) => UNFINISHED.has(issue.code)) ? raw : null;
  } catch {
    return null;
  }
}
