import path from "node:path";
import { type Config, readConfig } from "../../src/server/config";
import { openStore } from "../../src/server/store";
import type { Store } from "../../src/server/types";

/** Phần chung của các lệnh trong thư mục scripts. */

export const ROOT = path.resolve(import.meta.dirname, "../..");

/** Chạy một lệnh; lỗi thì in câu báo và thoát với mã 1. */
export async function runCommand(work: () => Promise<void>): Promise<void> {
  try {
    await work();
  } catch (error) {
    console.error(`\n${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}

/** Mở đúng kho dữ liệu mà máy chủ đang dùng, làm xong thì đóng lại. */
export async function withStore<T>(work: (store: Store, config: Config) => Promise<T>): Promise<T> {
  const config = readConfig();
  const store = await openStore(config);
  try {
    return await work(store, config);
  } finally {
    await store.close();
  }
}
