import { mkdtempSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import v8 from "node:v8";
import vm from "node:vm";
import { type Client, createClient } from "@libsql/client";
import { expect, onTestFinished } from "vitest";
import { AppError } from "../../src/server/errors";
import { openStore } from "../../src/server/store";
import type { Store } from "../../src/server/types";
import type { ErrorCode } from "../../src/shared/api";

// Trên Windows, libSQL chỉ thật sự nhả tệp sau khi bộ dọn rác chạy; không gọi nó thì không xoá được thư mục tạm.
v8.setFlagsFromString("--expose_gc");
const collectGarbage = vm.runInNewContext("gc") as () => void;

/** Thư mục tạm của riêng kiểm thử đang chạy, tự xoá khi kiểm thử xong. */
export function tempDir(): string {
  const dir = mkdtempSync(path.join(tmpdir(), "cv-manager-test-"));
  onTestFinished(async () => {
    collectGarbage();
    await rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  });
  return dir;
}

export async function tempStore(dataDir = tempDir()): Promise<Store> {
  const store = await openStore({ dataDir });
  onTestFinished(() => store.close());
  return store;
}

/** Kết nối thẳng vào tệp dữ liệu, để kiểm tra những thứ Store không cho thấy. */
export function rawDatabase(dataDir: string): Client {
  const client = createClient({ url: pathToFileURL(path.join(dataDir, "cv.db")).href, timeout: 2000 });
  onTestFinished(() => client.close());
  return client;
}

/** Chờ một thao tác bị từ chối với đúng mã lỗi, trả về lỗi để xem thêm chi tiết. */
export async function rejection(work: Promise<unknown>, code: ErrorCode): Promise<AppError> {
  const error = await work.then(
    () => undefined,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(AppError);
  expect((error as AppError).code).toBe(code);
  return error as AppError;
}
