import { mkdir, readdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Store } from "./types";

const KEEP = 14;
const AUTO_FILE = /^auto-\d{4}-\d{2}-\d{2}\.json$/;

/** Tên tệp theo ngày trên máy người dùng, ví dụ auto-2026-12-29.json */
export function backupName(prefix: string, date = new Date()): string {
  const two = (value: number) => String(value).padStart(2, "0");
  return `${prefix}-${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}.json`;
}

/** Sao lưu mỗi ngày một lần vào dataDir/backups và giữ 14 bản mới nhất. Trả về đường dẫn tệp vừa tạo. */
export async function backupToday(store: Store, dataDir: string): Promise<string | null> {
  const dir = path.join(dataDir, "backups");
  await mkdir(dir, { recursive: true });
  const files = (await readdir(dir)).filter((name) => AUTO_FILE.test(name)).sort();
  const name = backupName("auto");
  if (files.includes(name)) return null;

  const backup = await store.exportBackup();
  // CSDL trống thường là do trỏ nhầm thư mục hoặc mất dữ liệu: đừng để bản trống đẩy các bản tốt ra ngoài.
  if (backup.cvs.length === 0) return null;

  const file = path.join(dir, name);
  // Ghi ra tệp tạm rồi mới đổi tên, nên tắt máy giữa chừng không để lại một bản sao lưu dở dang.
  await writeFile(`${file}.tmp`, JSON.stringify(backup));
  await rename(`${file}.tmp`, file);
  for (const old of [...files, name].slice(0, -KEEP)) await rm(path.join(dir, old), { force: true });
  return file;
}
