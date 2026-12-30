import { onTestFinished, vi } from "vitest";
import { pdfFileName } from "../../src/cv/text";
import { createApp } from "../../src/server/app";
import { type Config, readConfig } from "../../src/server/config";
import type { PdfService, Store } from "../../src/server/types";
import type { ApiErrorBody } from "../../src/shared/api";
import { tempDir, tempStore } from "./store-setup";

type App = ReturnType<typeof createApp>;
type PdfInput = Parameters<PdfService["cvPdf"]>[0];

export const ORIGIN = "http://localhost:3100";

/** Ứng dụng thật trên dữ liệu tạm; chỉ phần in PDF là giả, và ghi lại mọi thứ được đưa cho nó. */
export async function testApp(options: Partial<Config> = {}) {
  const dataDir = tempDir();
  const store = await tempStore(dataDir);
  const printed: PdfInput[] = [];
  const pdf: PdfService = {
    browserInfo: () => ({ found: true, name: "Chrome giả" }),
    async cvPdf(input) {
      printed.push(input);
      const fileName = pdfFileName(input.profile, input.cv.content.headline);
      return { bytes: new TextEncoder().encode(`%PDF-giả ${fileName}`), fileName };
    },
    close: async () => {},
  };
  const config: Config = { ...readConfig({ CV_DATA_DIR: dataDir }), ...options };
  const app = createApp({ store, pdf, config });
  return { app, store, pdf, printed, config };
}

type BrowserOptions = { headers?: Record<string, string>; origin?: string; address?: string };

/**
 * Một trình duyệt đang mở trang của ứng dụng: nhớ cookie, và tự gửi kèm Origin khi thay đổi dữ liệu
 * giống trình duyệt thật.
 */
export function browser(app: App, { headers = {}, origin = ORIGIN, address = "127.0.0.1" }: BrowserOptions = {}) {
  const cookies = new Map<string, string>();
  const bindings = { incoming: { socket: { remoteAddress: address } } } as unknown as Parameters<App["request"]>[2];

  async function send(path: string, init: RequestInit = {}): Promise<Response> {
    const sent = new Headers();
    if (init.method && !["GET", "HEAD"].includes(init.method)) sent.set("Origin", origin);
    if (cookies.size > 0) sent.set("Cookie", [...cookies].map(([name, value]) => `${name}=${value}`).join("; "));
    for (const [name, value] of [...new Headers(headers), ...new Headers(init.headers)]) sent.set(name, value);
    const response = await app.request(origin + path, { ...init, headers: sent }, bindings);
    for (const cookie of response.headers.getSetCookie()) {
      const [, name, value] = /^([^=]+)=([^;]*)/.exec(cookie)!;
      if (value) cookies.set(name, value);
      else cookies.delete(name);
    }
    return response;
  }

  return {
    cookies,
    send,
    get: (path: string) => send(path),
    json: (method: string, path: string, body: unknown) =>
      send(path, { method, body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }),
  };
}

/** Trình duyệt đã đăng nhập sẵn, bỏ qua bước nhập mật khẩu vì bước đó cố ý chạy chậm. */
export async function ownerBrowser(app: App, store: Store, options?: BrowserOptions) {
  const owner = browser(app, options);
  owner.cookies.set("cv_session", (await store.createSession()).token);
  return owner;
}

/**
 * Nối mã gọi API của trang quản trị (src/admin/api.ts) vào thẳng ứng dụng, với người dùng đã đăng nhập:
 * hai bên hiểu khác nhau về đường dẫn hay dữ liệu là kiểm thử báo ngay.
 */
export async function connectAdmin(app: App, store: Store) {
  const owner = await ownerBrowser(app, store);
  vi.stubGlobal("fetch", owner.send);
  onTestFinished(() => void vi.unstubAllGlobals());
  return owner;
}

export async function errorOf(response: Response) {
  const { error } = (await response.json()) as ApiErrorBody;
  return { status: response.status, ...error };
}
