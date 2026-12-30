import { z } from "zod";
import { cvInputSchema, type CvRecord, profileSchema } from "../../cv/schema";
import { MAX_PHOTO_BYTES } from "../../shared/api";
import { photoIdOf, sniffImage } from "../photo";
import type { Photo, Store } from "../types";
import { parseInput, settingsSchema } from "../validation";
import type { Connection } from "./connection";
import { insertCv, listCvs } from "./cvs";
import { readSettings, writeMeta } from "./meta";
import { findPhoto, insertPhoto, readProfile } from "./profile";
import { cvs, cvVersions, photos } from "./tables";

/** Mốc lớn nhất mà Date hiểu được; vượt quá thì trang công khai không in nổi ngày cập nhật. */
const time = z.number().int().nonnegative().max(8.64e15);
/** Số phiên bản còn tăng thêm sau mỗi lần lưu, nên phải cách xa giới hạn số nguyên của JavaScript. */
const MAX_VERSION = 1e9;
const cvRecordSchema: z.ZodType<CvRecord> = cvInputSchema.extend({
  id: z.string().min(1).max(64),
  version: z.number().int().positive().max(MAX_VERSION),
  createdAt: time,
  updatedAt: time,
  deletedAt: time.nullable(),
});

const photoSchema = z
  .object({ id: z.string(), mime: z.string(), base64: z.string() })
  .transform(({ id, mime, base64 }, ctx): Photo => {
    const bytes = Buffer.from(base64, "base64");
    const problem =
      bytes.length > MAX_PHOTO_BYTES
        ? "Ảnh lớn hơn 5 MB"
        : sniffImage(bytes) !== mime
          ? "Ảnh phải là PNG, JPEG hoặc WebP"
          : photoIdOf(bytes) !== id
            ? "Dữ liệu ảnh không khớp với mã ảnh, có thể tệp đã hỏng"
            : null;
    if (problem) ctx.addIssue({ code: "custom", message: problem });
    return { id, mime, bytes };
  });

const backupSchema = z
  .object({
    format: z.literal("cv-manager-backup", "Đây không phải tệp sao lưu của ứng dụng này"),
    formatVersion: z.literal(1, "Tệp do phiên bản ứng dụng khác tạo ra"),
    profile: profileSchema,
    settings: settingsSchema,
    cvs: z.array(cvRecordSchema),
    photos: z.array(photoSchema),
  })
  .superRefine(({ profile, settings, cvs, photos }, ctx) => {
    const problem = (path: PropertyKey[], message: string) => ctx.addIssue({ code: "custom", path, message });
    const ids = new Set<string>();
    const liveSlugs = new Set<string>();
    cvs.forEach((cv, index) => {
      if (ids.has(cv.id)) problem(["cvs", index, "id"], "Hai CV có cùng mã");
      ids.add(cv.id);
      if (cv.deletedAt !== null) return;
      if (liveSlugs.has(cv.slug)) problem(["cvs", index, "slug"], "Hai CV có cùng đường dẫn");
      liveSlugs.add(cv.slug);
    });
    if (settings.defaultCvId && !ids.has(settings.defaultCvId))
      problem(["settings", "defaultCvId"], "CV làm trang chính không có trong tệp");
    if (profile.photoId && !photos.some((photo) => photo.id === profile.photoId))
      problem(["profile", "photoId"], "Ảnh trong hồ sơ không có trong tệp");
  });

export function backupStore({ write }: Connection): Pick<Store, "exportBackup" | "restoreBackup"> {
  return {
    // Đọc trong một giao dịch để hồ sơ, ảnh và CV thuộc cùng một thời điểm.
    exportBackup: () =>
      write(async (tx) => {
        const profile = await readProfile(tx);
        const photo = profile.photoId ? await findPhoto(tx, profile.photoId) : null;
        return {
          format: "cv-manager-backup",
          formatVersion: 1,
          exportedAt: new Date().toISOString(),
          profile,
          settings: await readSettings(tx),
          cvs: await listCvs(tx),
          photos: photo
            ? [{ id: photo.id, mime: photo.mime, base64: Buffer.from(photo.bytes).toString("base64") }]
            : [],
        };
      }),

    restoreBackup: async (input) => {
      const backup = parseInput(
        backupSchema,
        input,
        "Tệp sao lưu không dùng được, dữ liệu hiện có vẫn giữ nguyên. Chi tiết",
      );
      return write(async (tx) => {
        const before = await tx.select({ id: cvs.id, version: cvs.version }).from(cvs);
        const versions = new Map(before.map((row) => [row.id, row.version]));
        await tx.delete(cvVersions);
        await tx.delete(cvs);
        await tx.delete(photos);
        for (const photo of backup.photos) await insertPhoto(tx, photo);
        for (const cv of backup.cvs) {
          // Thẻ trình duyệt còn mở CV này phải bị báo sửa chồng, không được ghi đè lên bản vừa khôi phục.
          const known = versions.get(cv.id);
          const version = known === undefined ? cv.version : Math.max(known, cv.version) + 1;
          await insertCv(tx, { ...cv, version }, Date.now());
        }
        await writeMeta(tx, "profile", backup.profile);
        await writeMeta(tx, "settings", backup.settings);
        return { cvs: backup.cvs.length, photos: backup.photos.length };
      });
    },
  };
}
