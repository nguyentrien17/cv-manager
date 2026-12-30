import { mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Browser, Page } from "puppeteer-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CvInput } from "../../src/cv/schema";
import {
  type BrowserApp,
  browserPaths,
  type BrowserSession,
  BrowserTimeoutError,
  createBrowserPool,
  findBrowser,
} from "../../src/server/browser";
import { createPdfService } from "../../src/server/pdf";
import { sampleCvEn, sampleProfile } from "../fixtures/sample";

/** Những tình huống không gây ra được bằng trình duyệt thật: treo, không khởi động được, in quá đông. */

const app: BrowserApp = { path: "/trinh-duyet-gia", name: "Google Chrome", stamp: "1" };
const never = new Promise<never>(() => {});
const fakePdf = Buffer.from("%PDF-1.4\n…\n%%EOF\n");

/** Trình duyệt giả, `print` quyết định thẻ in ra gì. */
function fakeSession(print: () => Promise<Uint8Array> = async () => fakePdf) {
  const page = {
    setOfflineMode: async () => {},
    setJavaScriptEnabled: async () => {},
    emulateMediaType: async () => {},
    setContent: async () => {},
    pdf: print,
    close: async () => {},
  } as unknown as Page;
  const browser = { newPage: async () => page, once: () => {} } as unknown as Browser;
  return { ready: Promise.resolve(browser), stop: vi.fn(async () => {}) } satisfies BrowserSession;
}
const startFake = (): BrowserSession => fakeSession();

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "cv-manager-test-service-"));
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(dir, { recursive: true, force: true });
});

let unique = 0;
const freshCv = (): CvInput => ({
  ...sampleCvEn,
  content: { ...sampleCvEn.content, headline: `Web Developer ${++unique}` },
});

describe("tìm trình duyệt", () => {
  it("Windows: tìm cả bản cài riêng cho một tài khoản, ưu tiên Chrome rồi mới tới Edge", () => {
    const env = {
      ProgramFiles: "C:\\Program Files",
      "ProgramFiles(x86)": "C:\\Program Files (x86)",
      LOCALAPPDATA: "C:\\Users\\Trần Mẫu\\AppData\\Local",
    };
    expect(browserPaths("win32", env, "")).toEqual([
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Users\\Trần Mẫu\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
      "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
      "C:\\Users\\Trần Mẫu\\AppData\\Local\\Microsoft\\Edge\\Application\\msedge.exe",
    ]);
  });

  it("macOS và Linux có đủ Chrome lẫn Edge", () => {
    expect(browserPaths("darwin", {}, "/Users/mau")).toContain(
      "/Users/mau/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    );
    expect(browserPaths("linux", {}, "/home/mau")).toEqual(
      expect.arrayContaining(["/usr/bin/google-chrome-stable", "/usr/bin/microsoft-edge-stable", "/usr/bin/chromium"]),
    );
  });

  it("CHROME_PATH được ưu tiên, kể cả khi gõ kèm dấu ngoặc kép; sai đường dẫn thì tìm ở nơi thường gặp", () => {
    const file = path.join(dir, "msedge.exe");
    writeFileSync(file, "", { mode: 0o755 });
    expect(findBrowser({ CHROME_PATH: `"${file}"` })).toMatchObject({ path: file, name: "Microsoft Edge" });

    const usual = findBrowser({ ...process.env, CHROME_PATH: "" });
    expect(findBrowser({ ...process.env, CHROME_PATH: path.join(dir, "khong-co.exe") })).toEqual(usual);
    // Trỏ nhầm vào thư mục cũng không được coi là trình duyệt.
    expect(findBrowser({ ...process.env, CHROME_PATH: dir })).toEqual(usual);
  });
});

describe("trình duyệt dùng chung", () => {
  it("nhiều yêu cầu cùng lúc chỉ khởi động một lần", async () => {
    const start = vi.fn(() => fakeSession());
    const pool = createBrowserPool({ start });
    await Promise.all(Array.from({ length: 5 }, () => pool.withPage(app, 1000, async () => {})));
    expect(start).toHaveBeenCalledTimes(1);
  });

  it("để không một lúc thì tự đóng, đang có việc thì không", async () => {
    const session = fakeSession();
    const start = vi.fn(() => session);
    const pool = createBrowserPool({ start, idleMs: 60 });
    let finish = () => {};
    const working = pool.withPage(app, 5000, () => new Promise<void>((resolve) => (finish = resolve)));
    await pool.withPage(app, 5000, async () => {});
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(session.stop).not.toHaveBeenCalled();

    finish();
    await working;
    await expect.poll(() => session.stop.mock.calls.length).toBe(1);
    await pool.withPage(app, 5000, async () => {});
    expect(start).toHaveBeenCalledTimes(2);
  });

  it("khởi động hỏng một lần thì thử lại; hỏng cả hai lần thì báo lỗi nhưng lần sau vẫn thử tiếp", async () => {
    const broken = (): BrowserSession => ({ ready: Promise.reject(new Error("không mở được")), stop: async () => {} });
    const flaky = vi.fn(startFake).mockImplementationOnce(broken);
    await expect(createBrowserPool({ start: flaky }).withPage(app, 1000, async () => "xong")).resolves.toBe("xong");

    const start = vi.fn(broken);
    const pool = createBrowserPool({ start });
    await expect(pool.withPage(app, 1000, async () => "xong")).rejects.toThrow("không mở được");
    start.mockImplementation(startFake);
    await expect(pool.withPage(app, 1000, async () => "xong")).resolves.toBe("xong");
  });

  it("trình duyệt treo ngay lúc khởi động thì bị dừng, không nằm lại chạy ngầm", async () => {
    const stop = vi.fn(async () => {});
    const pool = createBrowserPool({ start: () => ({ ready: never, stop }) });
    await expect(pool.withPage(app, 50, async () => {})).rejects.toBeInstanceOf(BrowserTimeoutError);
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it("đóng lúc đang khởi động thì dừng luôn bản đó và không mở bản mới", async () => {
    const starting = Promise.withResolvers<Browser>();
    const stop = vi.fn(async () => starting.reject(new Error("bị dừng")));
    const start = vi.fn(() => ({ ready: starting.promise, stop }));
    const pool = createBrowserPool({ start });
    const job = expect(pool.withPage(app, 5000, async () => {})).rejects.toThrow();
    await pool.close();
    await job;
    expect(stop).toHaveBeenCalled();
    expect(start).toHaveBeenCalledTimes(1);
  });
});

describe("dịch vụ PDF", () => {
  const print = (service: ReturnType<typeof createPdfService>, cv = freshCv()) =>
    service.cvPdf({ profile: sampleProfile, cv, surface: "pdf", photo: null });

  it("máy không có trình duyệt: nói rõ phải cài gì và cách khác để có PDF", async () => {
    const service = createPdfService({ cacheDir: dir, pool: createBrowserPool({ find: () => null }) });
    expect(service.browserInfo()).toEqual({ found: false, name: null });
    await expect(print(service)).rejects.toMatchObject({
      code: "no_browser",
      message: expect.stringMatching(/Chrome.*Edge.*bản in/s),
    });
  });

  it("in bị treo thì báo lỗi khi hết giờ, lần sau dùng trình duyệt mới và in được", async () => {
    const hung = fakeSession(() => never);
    const start = vi.fn(startFake).mockReturnValueOnce(hung);
    const service = createPdfService({
      cacheDir: dir,
      pool: createBrowserPool({ find: () => app, start }),
      timeLimitMs: 100,
    });
    const cv = freshCv();
    await expect(print(service, cv)).rejects.toMatchObject({ code: "internal", message: expect.stringContaining("giây") });
    expect(hung.stop).toHaveBeenCalled();
    await expect(print(service, cv)).resolves.toMatchObject({ bytes: fakePdf });
  });

  it("mỗi lúc chỉ in tối đa hai CV, CV xếp hàng không bị tính giờ chờ", async () => {
    let running = 0;
    let most = 0;
    const slow = async () => {
      most = Math.max(most, ++running);
      await new Promise((resolve) => setTimeout(resolve, 60));
      running--;
      return fakePdf;
    };
    const service = createPdfService({
      cacheDir: dir,
      pool: createBrowserPool({ find: () => app, start: () => fakeSession(slow) }),
      timeLimitMs: 150,
    });
    await Promise.all(Array.from({ length: 8 }, () => print(service)));
    expect(most).toBe(2);
  });

  it("chỉ giữ 60 tệp đệm dùng gần đây nhất, dọn tệp ghi dở cũ, không đụng tệp lạ", async () => {
    const name = (index: number) => `${index.toString(16).padStart(64, "0")}.pdf`;
    const age = (file: string, hours: number) => {
      const at = new Date(Date.now() - hours * 3_600_000);
      writeFileSync(path.join(dir, file), fakePdf);
      utimesSync(path.join(dir, file), at, at);
    };
    for (let index = 0; index < 70; index++) age(name(index), index + 1);
    age("dang-ghi.tmp", 5);
    age("vua-ghi.tmp", 0);
    age("ghi-chu.txt", 100);
    await print(createPdfService({ cacheDir: dir, pool: createBrowserPool({ find: () => app, start: startFake }) }));

    const files = readdirSync(dir);
    expect(files.filter((file) => file.endsWith(".pdf"))).toHaveLength(60);
    expect(files).toContain(name(0));
    expect(files).toContain(name(58));
    expect(files).not.toContain(name(59));
    expect(files).toContain("vua-ghi.tmp");
    expect(files).not.toContain("dang-ghi.tmp");
    expect(files).toContain("ghi-chu.txt");
  });

  it("không ghi được bộ nhớ đệm thì người dùng vẫn nhận được PDF", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const blocked = path.join(dir, "la-tep-khong-phai-thu-muc");
    writeFileSync(blocked, "");
    const service = createPdfService({ cacheDir: blocked, pool: createBrowserPool({ find: () => app, start: startFake }) });
    await expect(print(service)).resolves.toMatchObject({ bytes: fakePdf });
    expect(warn).toHaveBeenCalled();
  });
});
