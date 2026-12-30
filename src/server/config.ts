import path from "node:path";

/** Thư mục dự án, tính từ vị trí tệp này để chạy lệnh từ thư mục nào cũng ra đúng chỗ. */
const ROOT = path.resolve(import.meta.dirname, "../..");

export type Config = {
  port: number;
  host: string;
  dataDir: string;
  /** Để trống thì dùng tệp cv.db trong dataDir. */
  databaseUrl?: string;
  authToken?: string;
  /** Chỉ bật khi đứng sau proxy của chính mình: lúc đó mới tin các tiêu đề X-Forwarded-*. */
  trustProxy: boolean;
  /** Bản dựng của trang quản trị (npm run build). */
  adminDir: string;
  publicDir: string;
};

export function readConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const port = Number(env.PORT || 3100);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error(`PORT phải là một số từ 1 đến 65535, hiện đang là "${env.PORT}".`);
  return {
    port,
    // Chỉ máy này mở được. Muốn máy khác trong mạng xem thì đặt HOST=0.0.0.0.
    host: env.HOST || "127.0.0.1",
    dataDir: path.resolve(ROOT, env.CV_DATA_DIR || "data"),
    databaseUrl: env.DATABASE_URL || undefined,
    authToken: env.DATABASE_AUTH_TOKEN || undefined,
    trustProxy: env.TRUST_PROXY === "1",
    adminDir: path.join(ROOT, "dist/admin"),
    publicDir: path.join(ROOT, "public"),
  };
}
