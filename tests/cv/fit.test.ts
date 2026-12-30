import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Browser, Page } from "puppeteer-core";
import ts from "typescript";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { renderA4Html } from "@/cv/render/html";
import type * as Measure from "@/cv/render/measure";
import { type CvInput, TEMPLATES, type TemplateId, type Theme } from "@/cv/schema";
import { type BrowserSession, findBrowser, startBrowser } from "@/server/browser";
import { embeddedFontCss } from "@/server/fonts";
import { createPdfService } from "@/server/pdf";
import type { PdfService } from "@/server/types";
import { sampleCvVi, sampleProfile } from "../fixtures/sample";

/**
 * Trang soạn thảo báo "1 trang" bằng cách đo HTML, còn tệp nộp thì do trình duyệt in ra.
 * Hai con số phải khớp nhau đúng tại ranh giới 1–2 trang, chỗ người dùng dựa vào để quyết định.
 */

declare global {
  interface Window {
    measure: typeof Measure;
  }
}

/** CV mẫu thêm `extra` công việc để dài vừa ý. */
function longerCv(template: TemplateId, extra: number, theme: Partial<Theme> = {}): CvInput {
  const cv = structuredClone(sampleCvVi);
  Object.assign(cv.content.theme, { template }, theme);
  const jobs = cv.content.sections.find((section) => section.kind === "entries");
  if (!jobs) throw new Error("CV mẫu thiếu mục kinh nghiệm");
  const last = jobs.entries[jobs.entries.length - 1];
  for (let index = 0; index < extra; index++) jobs.entries.push({ ...structuredClone(last), id: `them-${index}` });
  return cv;
}

const withTheme = (cv: CvInput, theme: Partial<Theme>): CvInput => ({
  ...cv,
  content: { ...cv.content, theme: { ...cv.content.theme, ...theme } },
});

const pageCount = (pdf: Uint8Array) => Buffer.from(pdf).toString("latin1").match(/\/Type\s*\/Page\b(?!s)/g)?.length ?? 0;

describe.skipIf(!findBrowser())("số trang", { timeout: 60_000 }, () => {
  let session: BrowserSession;
  let page: Page;
  let pdf: PdfService;
  let cacheDir: string;

  beforeAll(async () => {
    const source = await readFile(path.join(import.meta.dirname, "../../src/cv/render/measure.ts"), "utf8");
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    });
    session = startBrowser(findBrowser()!);
    const browser: Browser = await session.ready;
    page = await browser.newPage();
    await page.evaluateOnNewDocument(`{ const exports = {}; ${outputText}; window.measure = exports; }`);
    await page.goto("about:blank");
    cacheDir = await mkdtemp(path.join(tmpdir(), "cv-fit-"));
    pdf = createPdfService({ cacheDir });
  }, 60_000);

  afterAll(async () => {
    await Promise.all([session?.stop(), pdf?.close()]);
    if (cacheDir) await rm(cacheDir, { recursive: true, force: true });
  });

  async function show(cv: CvInput) {
    const fontCss = embeddedFontCss(cv.content.theme.font);
    await page.setContent(renderA4Html({ profile: sampleProfile, cv, surface: "pdf", photoUrl: null, fontCss }));
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
  }

  /** Số trang ước lượng ở từng cỡ chữ từ 85% đến 115%, như khi kéo thanh cỡ chữ. */
  const estimates = () =>
    page.evaluate(() => {
      const article = document.querySelector<HTMLElement>(".cv")!;
      return Array.from({ length: 31 }, (_, index) => {
        article.style.setProperty("--scale", String((85 + index) / 100));
        return { scale: (85 + index) / 100, pages: window.measure.measurePages(article).pages };
      });
    });

  const printedPages = async (cv: CvInput) =>
    pageCount((await pdf.cvPdf({ profile: sampleProfile, cv, surface: "pdf", photo: null })).bytes);

  it.each(TEMPLATES)("mẫu %s: ước lượng khớp với PDF ngay tại ranh giới 1–2 trang", async (template) => {
    for (let extra = 0; extra < 12; extra++) {
      const cv = longerCv(template, extra);
      await show(cv);
      const sizes = await estimates();
      const first = sizes.findIndex((size) => size.pages === 2);
      if (first < 1) continue;
      expect(await printedPages(withTheme(cv, { scale: sizes[first - 1].scale }))).toBe(1);
      expect(await printedPages(withTheme(cv, { scale: sizes[first].scale }))).toBe(2);
      return;
    }
    throw new Error("CV mẫu không chạm ranh giới 1–2 trang");
  });

  it.each(TEMPLATES)("mẫu %s: nút thu gọn cho ra đúng 1 trang và không thu quá mức cần thiết", async (template) => {
    const start = { scale: 1.1, density: "relaxed" } as const;
    for (let extra = 0; extra < 12; extra++) {
      const cv = longerCv(template, extra, start);
      await show(cv);
      const result = await page.evaluate((current) => {
        const article = document.querySelector<HTMLElement>(".cv")!;
        const { pages } = window.measure.measurePages(article);
        return { pages, fit: window.measure.findOnePageFit(article, current) };
      }, start);
      if (result.pages === 1) continue;
      expect(result.fit, "không tìm được cỡ vừa một trang").not.toBeNull();
      const fit = result.fit!;
      expect(await printedPages(withTheme(cv, fit))).toBe(1);
      expect(await printedPages(withTheme(cv, { ...fit, scale: Math.round(fit.scale * 100 + 1) / 100 }))).toBe(2);
      return;
    }
    throw new Error("CV mẫu không vượt quá một trang");
  });

  it("nội dung quá dài thì nút thu gọn báo không được, không ép chữ nhỏ quá mức", async () => {
    await show(longerCv("classic", 12));
    const fit = await page.evaluate(() =>
      window.measure.findOnePageFit(document.querySelector<HTMLElement>(".cv")!, { scale: 1, density: "normal" }),
    );
    expect(fit).toBeNull();
  });
});
