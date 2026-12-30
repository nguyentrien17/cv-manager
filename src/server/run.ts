import { spawn } from "node:child_process";
import { createServer, type Server } from "node:http";
import path from "node:path";
import { getRequestListener } from "@hono/node-server";
import { createApp } from "./app";
import { backupToday } from "./auto-backup";
import { readConfig } from "./config";
import { createPdfService } from "./pdf";
import { openStore } from "./store";
import type { Store } from "./types";

const BACKUP_CHECK_MS = 6 * 60 * 60 * 1000;
const STOP_LIMIT_MS = 8000;

export async function run({ dev, open }: { dev: boolean; open: boolean }) {
  const config = readConfig();
  const { port, host, dataDir } = config;
  const shownHost = ["127.0.0.1", "::1", "0.0.0.0", "::"].includes(host) ? "localhost" : host;
  const baseUrl = `http://${shownHost}:${port}`;
  const adminUrl = `${baseUrl}/admin`;

  // Hỏi trước thay vì chỉ chờ lỗi trùng cổng: Windows vẫn cho nghe ở 127.0.0.1 khi ứng dụng khác
  // đang giữ cùng cổng trên mọi địa chỉ, và lúc đó localhost lại mở ra ứng dụng kia.
  const occupant = await whoAnswers(baseUrl);
  if (occupant === "this-app") {
    console.log(`Ứng dụng đang chạy sẵn: ${adminUrl}`);
    if (open) openBrowser(adminUrl);
    process.exit(0);
  }
  if (occupant === "another-app") throw new Error(portTaken(port));

  const store = await openStore(config);
  const pdf = createPdfService({ cacheDir: path.join(dataDir, "cache") });
  const handle = getRequestListener(createApp({ store, pdf, config }).fetch);
  const server = createServer((req, res) => void handle(req, res));
  const vite = dev ? await serveAdminWithVite(server, handle) : null;
  await listen(server, port, host);

  console.log(`\nQuản lý CV đang chạy: ${adminUrl}`);
  console.log(`Dữ liệu nằm ở: ${dataDir}`);
  if (!(await store.hasPassword()))
    console.log("Chưa đặt mật khẩu quản trị. Mở thêm một cửa sổ lệnh ở thư mục này và chạy: npm run password");
  console.log("Nhấn Ctrl+C để dừng.\n");
  if (open) openBrowser(adminUrl);

  // Máy ở chế độ ngủ rồi mở lại thì ứng dụng chạy nhiều ngày liền, nên phải kiểm tra lại định kỳ.
  void autoBackup(store, dataDir);
  setInterval(() => void autoBackup(store, dataDir), BACKUP_CHECK_MS).unref();

  let stopping = false;
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    console.log("Đang dừng…");
    setTimeout(() => process.exit(1), STOP_LIMIT_MS).unref();
    await vite?.close();
    // Yêu cầu đang trả lời dở được thêm hai giây để xong.
    setTimeout(() => server.closeAllConnections(), 2000).unref();
    await new Promise((resolve) => server.close(resolve));
    await pdf.close();
    await store.close();
    process.exit(0);
  };
  // SIGHUP: người dùng bấm dấu X đóng cửa sổ lệnh trên Windows.
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, () => void stop());
}

async function whoAnswers(baseUrl: string): Promise<"nobody" | "this-app" | "another-app"> {
  const response = await fetch(`${baseUrl}/healthz`, { signal: AbortSignal.timeout(2000) }).catch(() => null);
  if (!response) return "nobody";
  const body = (await response.json().catch(() => null)) as { app?: string } | null;
  return body?.app === "cv-manager" ? "this-app" : "another-app";
}

function portTaken(port: number): string {
  const command = process.platform === "win32" ? `$env:PORT=${port + 100}; npm start` : `PORT=${port + 100} npm start`;
  return `Cổng ${port} đang được ứng dụng khác dùng.\nHãy tắt ứng dụng đó, hoặc chọn cổng khác bằng lệnh:\n  ${command}`;
}

function listen(server: Server, port: number, host: string): Promise<void> {
  return new Promise((resolve, reject) => {
    server.once("error", (error: NodeJS.ErrnoException) => {
      // EACCES: Windows giữ riêng một số dải cổng cho Hyper-V và WSL.
      const taken = error.code === "EADDRINUSE" || error.code === "EACCES";
      reject(taken ? new Error(portTaken(port)) : error);
    });
    server.listen(port, host, resolve);
  });
}

/** Khi phát triển, mọi địa chỉ /admin do Vite trả lời, trên cùng một cổng với phần còn lại. */
async function serveAdminWithVite(server: Server, handle: ReturnType<typeof getRequestListener>) {
  const vite = await (
    await import("vite")
  ).createServer({
    configFile: path.resolve(import.meta.dirname, "../../vite.config.ts"),
    server: { middlewareMode: true, ws: { server } },
  });
  server.removeAllListeners("request");
  server.on("request", (req, res) => {
    // Vite thêm /admin vào mọi địa chỉ trong index.html, kể cả phông chữ và biểu tượng do máy chủ này giữ.
    req.url = req.url?.replace(/^\/admin(?=\/(?:fonts\/|favicon\.svg))/, "");
    if (/^\/admin(?:[/?]|$)/.test(req.url ?? "")) vite.middlewares(req, res, () => void handle(req, res));
    else void handle(req, res);
  });
  return vite;
}

async function autoBackup(store: Store, dataDir: string) {
  try {
    const file = await backupToday(store, dataDir);
    if (file) console.log(`Đã sao lưu tự động: ${file}`);
  } catch (error) {
    console.error("Chưa sao lưu tự động được. Hãy kiểm tra ổ đĩa còn chỗ trống không.", error);
  }
}

function openBrowser(url: string) {
  const [command, ...args] =
    process.platform === "win32"
      ? ["cmd", "/c", "start", "", url]
      : [process.platform === "darwin" ? "open" : "xdg-open", url];
  spawn(command, args, { detached: true, stdio: "ignore", windowsHide: true })
    .on("error", () => console.log(`Không tự mở được trình duyệt. Hãy mở địa chỉ: ${url}`))
    .unref();
}
