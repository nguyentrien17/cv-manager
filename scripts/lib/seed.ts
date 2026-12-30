import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { cvInputSchema, type CvRecord, EMPTY_PROFILE, profileSchema } from "../../src/cv/schema";
import { photoIdOf, sniffImage } from "../../src/server/photo";
import type { Store } from "../../src/server/types";
import { parseInput } from "../../src/server/validation";
import type { BackupFile } from "../../src/shared/api";
import { ROOT } from "./run";

const seedSchema = z.object({ profile: profileSchema, cvs: z.array(cvInputSchema), defaultSlug: z.string() });

/**
 * Nạp nội dung ban đầu từ thư mục seed khi ứng dụng chưa có gì; đã có dữ liệu thì không đụng tới.
 * Trả về câu cho người dùng biết vừa làm gì.
 */
export async function setUp(store: Store, seedDir = path.join(ROOT, "seed")): Promise<string> {
  const isNew = (await store.listCvs()).length === 0 && isDeepStrictEqual(await store.getProfile(), EMPTY_PROFILE);
  if (!isNew) return "Đã có dữ liệu từ trước, giữ nguyên.";

  const file = path.join(seedDir, "index.ts");
  if (!existsSync(file)) return "Không có nội dung ban đầu nên ứng dụng bắt đầu trống. Hãy nhập hồ sơ và tạo CV trong trang quản trị.";
  const seed = parseInput(
    seedSchema,
    await import(/* @vite-ignore */ pathToFileURL(file).href),
    `Nội dung trong ${file} chưa hợp lệ`,
  );

  const now = Date.now();
  const cvs = seed.cvs.map((cv, index): CvRecord => {
    // Danh sách xếp CV mới sửa lên trước, nên lùi dần từng mili giây để giữ đúng thứ tự trong tệp.
    const at = now - index;
    return { ...cv, id: randomUUID(), version: 1, createdAt: at, updatedAt: at, deletedAt: null };
  });
  const home = cvs.find((cv) => cv.slug === seed.defaultSlug);
  if (!home) throw new Error(`Trong ${file}, defaultSlug là "${seed.defaultSlug}" nhưng không có CV nào mang đường dẫn này.`);

  const photo = await readPhoto(path.join(seedDir, "photo.png"));
  // Đi cùng đường với việc khôi phục bản sao lưu: tất cả nằm trong một giao dịch, nên hỏng giữa chừng
  // thì CSDL vẫn trống và chạy lại được từ đầu.
  await store.restoreBackup({
    format: "cv-manager-backup",
    formatVersion: 1,
    exportedAt: new Date(now).toISOString(),
    profile: { ...seed.profile, photoId: photo?.id ?? null },
    settings: { ...(await store.getSettings()), defaultCvId: home.id },
    cvs,
    photos: photo ? [photo] : [],
  });
  return `Đã nạp ${cvs.length} CV ban đầu.`;
}

async function readPhoto(file: string): Promise<BackupFile["photos"][number] | null> {
  if (!existsSync(file)) return null;
  const bytes = await readFile(file);
  const mime = sniffImage(bytes);
  if (!mime) throw new Error(`${file} không phải ảnh PNG, JPEG hoặc WebP.`);
  return { id: photoIdOf(bytes), mime, base64: bytes.toString("base64") };
}
