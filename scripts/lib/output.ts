import { mkdir, readdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import type { CvRecord } from "../../src/cv/schema";
import { pdfFileName } from "../../src/cv/text";
import { visiblePhoto } from "../../src/server/http";
import type { PdfService, SiteFile, Store } from "../../src/server/types";

/** Ghi kết quả xuất ra thư mục trên máy người dùng. */

/** Windows báo các lỗi này khi tệp đang mở ở chương trình khác hoặc được đặt chỉ đọc. */
const isHeld = (error: unknown) => ["EPERM", "EBUSY", "EACCES"].includes((error as NodeJS.ErrnoException).code ?? "");

const MARKER = ".cv-manager-export";

/** Thay toàn bộ nội dung thư mục bằng trang tĩnh mới, chỉ khi thư mục đó đúng là do lệnh này tạo ra. */
export async function writeSite(files: SiteFile[], dir: string): Promise<void> {
  await mkdir(dir, { recursive: true });
  const existing = await readdir(dir);
  if (existing.length > 0 && !existing.includes(MARKER))
    throw new Error(
      `Thư mục ${dir} có sẵn tệp không phải do lệnh này tạo ra nên không ghi đè.\n` +
        "Hãy chuyển các tệp đó đi nơi khác, hoặc xoá thư mục, rồi chạy lại.",
    );
  await writeFile(path.join(dir, MARKER), "Lệnh npm run export dọn sạch thư mục này mỗi lần chạy. Đừng để tệp riêng ở đây.\n");
  try {
    // Phải xoá bản cũ: CV không còn công khai thì không được nằm lại. Chừa các mục có dấu chấm ở đầu,
    // như .git hay .vercel, vì đó là của công cụ đưa trang lên mạng.
    for (const name of existing.filter((item) => !item.startsWith(".")))
      await rm(path.join(dir, name), { recursive: true, maxRetries: 5, retryDelay: 100 });
    for (const file of files) {
      const target = path.join(dir, file.path);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, file.bytes);
    }
  } catch (error) {
    if (!isHeld(error)) throw error;
    const { path: held } = error as NodeJS.ErrnoException;
    throw new Error(`Không thay được ${held} vì đang mở ở chương trình khác. Hãy đóng nó rồi chạy lại.`, { cause: error });
  }
}

export type SavedPdf = { cv: CvRecord; fileName: string; saved: boolean };

/** In bản nộp của mọi CV, kể cả bản nháp. `saved` là false khi tệp cũ đang bị giữ nên chưa thay được. */
export async function savePdfs(store: Store, pdf: PdfService, dir: string): Promise<SavedPdf[]> {
  const profile = await store.getProfile();
  const cvs = (await store.listCvs()).filter((cv) => cv.deletedAt === null);
  if (cvs.length === 0) throw new Error("Chưa có CV nào để xuất. Hãy tạo CV trong trang quản trị trước.");

  await mkdir(dir, { recursive: true });
  const names = fileNames(cvs.map((cv) => ({ name: pdfFileName(profile, cv.content.headline), slug: cv.slug })));
  const results: SavedPdf[] = [];
  for (const [index, cv] of cvs.entries()) {
    const photo = await visiblePhoto(store, profile, cv.content, "pdf");
    const { bytes } = await pdf.cvPdf({ profile, cv, surface: "pdf", photo });
    results.push({ cv, fileName: names[index], saved: await replaceFile(path.join(dir, names[index]), bytes) });
  }
  return results;
}

/**
 * Các CV trùng tên tệp thì đều được kèm đường dẫn của chúng. Không đánh số 1, 2 vì số phụ thuộc thứ tự
 * trong danh sách: sửa một CV là hai tệp có thể đổi chỗ cho nhau, rất dễ nộp nhầm.
 */
function fileNames(items: { name: string; slug: string }[]): string[] {
  // Windows và macOS coi "Web.pdf" và "WEB.pdf" là một tệp.
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  return items.map(({ name, slug }) =>
    items.filter((other) => same(other.name, name)).length > 1 ? name.replace(/\.pdf$/, `-${slug}.pdf`) : name,
  );
}

/** Ghi ra tệp tạm rồi mới đổi tên, nên có trục trặc thì tệp cũ vẫn còn nguyên. */
async function replaceFile(file: string, bytes: Uint8Array): Promise<boolean> {
  const temp = `${file}.tmp`;
  try {
    await writeFile(temp, bytes);
    // Phần mềm diệt virus hay giữ tệp vừa ghi trong chốc lát, nên thử lại vài lần rồi mới kết luận.
    for (let attempt = 1; attempt <= 5; attempt++) {
      if (attempt > 1) await sleep(200);
      try {
        await rename(temp, file);
        return true;
      } catch (error) {
        if (!isHeld(error)) throw error;
      }
    }
    return false;
  } finally {
    await rm(temp, { force: true });
  }
}
