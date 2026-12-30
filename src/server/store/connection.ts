import { mkdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { type Client, createClient, type ResultSet } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import type { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";
import type { OpenStore } from "../types";
import { UPGRADES } from "./tables";

/** Kiểu chung của kết nối thường và giao dịch, nên hàm truy vấn dùng được ở cả hai nơi. */
export type Db = BaseSQLiteDatabase<"async", ResultSet>;

export type Connection = {
  read<T>(work: (db: Db) => Promise<T>): Promise<T>;
  /** Một giao dịch ghi: `work` ném lỗi thì mọi thay đổi bên trong bị huỷ. */
  write<T>(work: (tx: Db) => Promise<T>): Promise<T>;
  close(): Promise<void>;
};

/** Thời gian chờ khi tiến trình khác (lệnh sao lưu, đặt mật khẩu) đang giữ khoá ghi. */
const BUSY_TIMEOUT_MS = 5000;

/**
 * @libsql/client mặc định mở nhiều kết nối tới cùng một tệp. Với SQLite cách đó có hai bẫy:
 * PRAGMA chỉ có tác dụng trên đúng kết nối đã chạy nó, và lệnh ghi thứ hai phải đứng chờ
 * giao dịch thứ nhất ngay trên luồng chính nên cả hai cùng kẹt cho tới lúc hết giờ.
 * Vì vậy ở đây chỉ có một kết nối và mọi việc xếp hàng lần lượt.
 */
export async function connect({ dataDir, databaseUrl, authToken }: Parameters<OpenStore>[0]): Promise<Connection> {
  mkdirSync(dataDir, { recursive: true });
  const url = databaseUrl || pathToFileURL(path.join(dataDir, "cv.db")).href;
  const local = url.startsWith("file:");
  const client = createClient({ url, authToken, concurrency: 1, timeout: BUSY_TIMEOUT_MS });
  try {
    if (local) await prepareLocalFile(client, url);
    await upgrade(client, local);
  } catch (error) {
    client.close();
    throw error;
  }

  const db = drizzle(client);
  let last: Promise<unknown> = Promise.resolve();
  const enqueue = <T>(job: () => Promise<T>): Promise<T> => {
    const result = last.then(job);
    last = result.catch(() => undefined);
    return result;
  };

  return {
    read: (work) => enqueue(() => work(db)),
    write: (work) => enqueue(() => db.transaction((tx) => work(tx))),
    close: () =>
      enqueue(async () => {
        if (client.closed) return;
        // Gộp nhật ký WAL vào cv.db để ai chép riêng tệp này vẫn có đủ dữ liệu.
        if (local) await client.execute("PRAGMA wal_checkpoint(TRUNCATE)");
        client.close();
      }),
  };
}

async function prepareLocalFile(client: Client, url: string) {
  // WAL cho phép lệnh sao lưu đọc dữ liệu trong lúc máy chủ đang ghi.
  const { rows } = await client.execute("PRAGMA journal_mode = WAL");
  if (rows[0]?.journal_mode !== "wal")
    throw new Error(
      `Không bật được chế độ WAL cho ${url}. Thường là do thư mục dữ liệu nằm trên ổ mạng; hãy đặt CV_DATA_DIR về ổ đĩa trong máy.`,
    );
  await client.execute("PRAGMA foreign_keys = ON");
}

/** Tạo hoặc nâng cấp cấu trúc trong một giao dịch, nên hai tiến trình cùng khởi động cũng không giẫm chân nhau. */
async function upgrade(client: Client, local: boolean) {
  const tx = await client.transaction("write");
  try {
    if (local) {
      // Không đặt được PRAGMA này bên trong giao dịch nhưng đọc được, nên đây là bằng chứng nó đang bật ở nơi ghi.
      const { rows } = await tx.execute("PRAGMA foreign_keys");
      if (rows[0]?.foreign_keys !== 1) throw new Error("SQLite không bật được kiểm tra khoá ngoại.");
    }
    await tx.execute("CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT");
    const { rows } = await tx.execute("SELECT value FROM meta WHERE key = 'schema_version'");
    const current = Number(rows[0]?.value ?? 0);
    if (current > UPGRADES.length)
      throw new Error("Dữ liệu này do phiên bản ứng dụng mới hơn tạo ra. Hãy cập nhật ứng dụng rồi mở lại.");
    for (const statements of UPGRADES.slice(current)) await tx.executeMultiple(statements);
    await tx.execute({
      sql: "INSERT INTO meta (key, value) VALUES ('schema_version', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
      args: [String(UPGRADES.length)],
    });
    await tx.commit();
  } finally {
    tx.close();
  }
}
