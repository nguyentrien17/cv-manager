import { createHash, randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rename, rm, stat, utimes, writeFile } from "node:fs/promises";
import path from "node:path";
import type { PDFOptions } from "puppeteer-core";
import { renderA4Html } from "../cv/render/html";
import { pdfFileName } from "../cv/text";
import { type BrowserApp, type BrowserPool, BrowserTimeoutError, createBrowserPool } from "./browser";
import { AppError } from "./errors";
import { embeddedFontCss } from "./fonts";
import type { CreatePdfService, PdfService, Photo } from "./types";

const TIME_LIMIT_MS = 25_000;
/** Mỗi thẻ đang in là một tiến trình riêng của trình duyệt; máy cá nhân không nên mở nhiều hơn. */
const MAX_PRINTING = 2;
const MAX_CACHED_FILES = 60;

const PRINT_OPTIONS: PDFOptions = {
  format: "A4",
  preferCSSPageSize: true,
  printBackground: true,
  tagged: true,
  waitForFonts: true,
  // Đã có giới hạn chung cho cả lần in, tính từ lúc khởi động trình duyệt.
  timeout: 0,
};

type Options = { cacheDir: string; pool?: BrowserPool; timeLimitMs?: number };

export const createPdfService = (({ cacheDir, pool = createBrowserPool(), timeLimitMs = TIME_LIMIT_MS }: Options) => {
  const cache = createFileCache(cacheDir);
  const limit = createLimit(MAX_PRINTING);
  const jobs = new Map<string, Promise<Uint8Array>>();

  function print(app: BrowserApp, html: string): Promise<Uint8Array> {
    return pool.withPage(app, timeLimitMs, async (page) => {
      // Tài liệu đã tự chứa phông và ảnh nên không cần mạng lẫn JavaScript.
      await page.setOfflineMode(true);
      await page.setJavaScriptEnabled(false);
      // Dựng theo kiểu in ngay từ đầu để phông nào bản in cần cũng được nạp trước khi in.
      await page.emulateMediaType("print");
      await page.setContent(html, { waitUntil: "load", timeout: 0 });
      return page.pdf(PRINT_OPTIONS);
    });
  }

  async function readOrPrint(app: BrowserApp, key: string, html: string): Promise<Uint8Array> {
    const cached = await cache.read(key);
    if (cached) return cached;
    const bytes = await limit(() => print(app, html)).catch((error: unknown) => {
      throw toAppError(error, app, timeLimitMs);
    });
    await cache.write(key, bytes);
    return bytes;
  }

  return {
    browserInfo() {
      const app = pool.find();
      return { found: app !== null, name: app?.name ?? null };
    },

    async cvPdf({ profile, cv, surface, photo }) {
      const app = pool.find();
      if (!app)
        throw new AppError(
          "no_browser",
          "Máy này chưa có Google Chrome hoặc Microsoft Edge nên chưa xuất được PDF. " +
            "Hãy cài một trong hai rồi thử lại, hoặc mở bản in của CV và chọn In, Lưu thành PDF.",
        );
      const fontCss = embeddedFontCss(cv.content.theme.font);
      const html = renderA4Html({ profile, cv, surface, photoUrl: photo && dataUrl(photo), fontCss });
      const key = createHash("sha256")
        .update(JSON.stringify([app.path, app.stamp, PRINT_OPTIONS]))
        .update(html)
        .digest("hex");

      // Bấm tải hai lần liền tay, hoặc xem trước và tải cùng lúc: chỉ in một lần.
      let job = jobs.get(key);
      if (!job) {
        job = readOrPrint(app, key, html).finally(() => jobs.delete(key));
        jobs.set(key, job);
      }
      return { bytes: await job, fileName: pdfFileName(profile, cv.content.headline) };
    },

    close: () => pool.close(),
  } satisfies PdfService;
}) satisfies CreatePdfService;

function dataUrl({ mime, bytes }: Photo): string {
  return `data:${mime};base64,${Buffer.from(bytes).toString("base64")}`;
}

function toAppError(error: unknown, app: BrowserApp, timeLimitMs: number): AppError {
  if (error instanceof BrowserTimeoutError)
    return new AppError(
      "internal",
      `Xuất PDF quá ${Math.round(timeLimitMs / 1000)} giây mà chưa xong nên đã dừng lại. ` +
        "Hãy đóng bớt chương trình đang chạy rồi thử lại.",
    );
  console.error("Lỗi khi in PDF:", error);
  return new AppError(
    "internal",
    `${app.name} gặp lỗi khi xuất PDF. Hãy thử lại; nếu vẫn lỗi, mở bản in của CV và chọn In, Lưu thành PDF.`,
  );
}

/** Cho tối đa `max` việc chạy cùng lúc, việc tới sau xếp hàng chờ. */
function createLimit(max: number) {
  const waiting: (() => void)[] = [];
  let running = 0;
  return async <T>(task: () => Promise<T>): Promise<T> => {
    if (running < max) running++;
    else await new Promise<void>((resolve) => waiting.push(resolve));
    try {
      return await task();
    } finally {
      // Nhường thẳng chỗ cho việc đang chờ, nếu không thì trả chỗ.
      const next = waiting.shift();
      if (next) next();
      else running--;
    }
  };
}

/**
 * Bộ nhớ đệm PDF trên đĩa, tên tệp là mã băm của nội dung. Đây chỉ là phần tăng tốc: đọc hay
 * ghi hỏng thì in lại, không làm hỏng yêu cầu của người dùng.
 */
function createFileCache(dir: string) {
  const fileOf = (key: string) => path.join(dir, `${key}.pdf`);

  /** Xoá bớt tệp lâu không dùng, và tệp ghi dở còn sót từ lần tắt máy đột ngột. */
  async function prune() {
    const files: { file: string; usedAt: number }[] = [];
    for (const name of await readdir(dir)) {
      const file = path.join(dir, name);
      // Lần dọn khác chạy cùng lúc có thể vừa xoá mất tệp này.
      const usedAt = (await stat(file).catch(() => null))?.mtimeMs;
      if (!usedAt) continue;
      if (/^[0-9a-f]{64}\.pdf$/.test(name)) files.push({ file, usedAt });
      else if (name.endsWith(".tmp") && Date.now() - usedAt > 3_600_000) await rm(file, { force: true });
    }
    files.sort((a, b) => b.usedAt - a.usedAt);
    for (const { file } of files.slice(MAX_CACHED_FILES)) await rm(file, { force: true });
  }

  return {
    async read(key: string): Promise<Uint8Array | null> {
      try {
        const bytes = await readFile(fileOf(key));
        // Mất điện lúc đang ghi có thể để lại tệp cụt.
        if (!bytes.subarray(0, 5).equals(Buffer.from("%PDF-")) || !bytes.subarray(-32).includes("%%EOF")) return null;
        const now = new Date();
        await utimes(fileOf(key), now, now);
        return bytes;
      } catch {
        return null;
      }
    },

    async write(key: string, bytes: Uint8Array): Promise<void> {
      const temp = path.join(dir, `${key}-${randomUUID()}.tmp`);
      try {
        await mkdir(dir, { recursive: true });
        await writeFile(temp, bytes);
        await rename(temp, fileOf(key));
        await prune();
      } catch (error) {
        console.warn("Không lưu được bộ nhớ đệm PDF:", error);
        await rm(temp, { force: true }).catch(() => {});
      }
    },
  };
}
