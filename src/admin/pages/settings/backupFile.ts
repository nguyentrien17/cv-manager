import { z } from "zod";
import { cvInputSchema, profileSchema } from "../../../cv/schema";
import type { BackupFile } from "../../../shared/api";

const count = z.number().int().nonnegative();

/**
 * Kiểm tra trước khi hỏi người dùng có muốn thay dữ liệu hay không. Máy chủ vẫn kiểm tra lại
 * lần nữa, kỹ hơn (ảnh có khớp mã không, đường dẫn có trùng không).
 */
const backupSchema: z.ZodType<BackupFile> = z.object({
  format: z.literal("cv-manager-backup"),
  formatVersion: z.literal(1),
  exportedAt: z.string(),
  profile: profileSchema,
  settings: z.object({ defaultCvId: z.string().nullable(), publicBaseUrl: z.string() }),
  cvs: z.array(
    cvInputSchema.extend({
      id: z.string().min(1),
      version: count,
      createdAt: count,
      updatedAt: count,
      deletedAt: count.nullable(),
    }),
  ),
  photos: z.array(z.object({ id: z.string(), mime: z.string(), base64: z.string() })),
});

const markSchema = z.object({ format: z.literal("cv-manager-backup"), formatVersion: z.number() });

export type ReadBackup = { ok: true; backup: BackupFile } | { ok: false; problem: string };

export function readBackup(text: string): ReadBackup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, problem: "Đây không phải tệp sao lưu của ứng dụng này, hoặc tệp tải về bị thiếu." };
  }
  const mark = markSchema.safeParse(data);
  if (!mark.success) return { ok: false, problem: "Đây không phải tệp sao lưu của ứng dụng này." };
  if (mark.data.formatVersion > 1)
    return { ok: false, problem: "Tệp do phiên bản mới hơn của ứng dụng tạo ra. Hãy cập nhật ứng dụng rồi thử lại." };

  const result = backupSchema.safeParse(data);
  if (result.success) return { ok: true, backup: result.data };
  const where = result.error.issues[0].path.join(".");
  return { ok: false, problem: `Tệp bị hỏng hoặc đã bị sửa tay, không khôi phục được (chỗ lỗi: ${where}).` };
}

/** Đếm CV theo cách người dùng nhìn thấy: trong thùng rác thì không tính là công khai hay nháp nữa. */
export function countCvs(cvs: BackupFile["cvs"]) {
  const live = cvs.filter((cv) => cv.deletedAt === null);
  const published = live.filter((cv) => cv.status === "published").length;
  return { published, drafts: live.length - published, trashed: cvs.length - live.length };
}

/** "3 công khai, 2 bản nháp, 1 trong thùng rác"; bỏ những phần bằng 0. */
export function describeCvs(cvs: BackupFile["cvs"]): string {
  const { published, drafts, trashed } = countCvs(cvs);
  const parts = [
    published > 0 && `${published} công khai`,
    drafts > 0 && `${drafts} bản nháp`,
    trashed > 0 && `${trashed} trong thùng rác`,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : "không có CV nào";
}
