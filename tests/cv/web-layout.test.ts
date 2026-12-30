import type { Page } from "puppeteer-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { renderWebHtml } from "@/cv/render/html";
import { type CvInput, TEMPLATES } from "@/cv/schema";
import { type BrowserSession, findBrowser, startBrowser } from "@/server/browser";
import { embeddedFontCss } from "@/server/fonts";
import { sampleCvVi, sampleProfile, stressCv } from "../fixtures/sample";

/** Điện thoại nhỏ nhất còn dùng, điện thoại phổ biến, điện thoại xoay ngang, máy tính bảng. */
const TOUCH_WIDTHS = [320, 390, 667, 768];
const DESKTOP_WIDTHS = [1024, 1280, 1920];
/** Vùng chạm tối thiểu trên màn hình cảm ứng, theo WCAG 2.2 là 24px; ở đây giữ mức thoải mái hơn. */
const MIN_TOUCH = 40;

describe.skipIf(!findBrowser())("bố cục trang công khai trong trình duyệt thật", { timeout: 60_000 }, () => {
  let session: BrowserSession;
  let page: Page;

  beforeAll(async () => {
    session = startBrowser(findBrowser()!);
    page = await (await session.ready).newPage();
  }, 60_000);
  afterAll(() => session?.stop());

  function render(cv: CvInput, template: (typeof TEMPLATES)[number]): string {
    const content = { ...cv.content, theme: { ...cv.content.theme, template } };
    return renderWebHtml({
      profile: { ...sampleProfile, photoId: "anh" },
      cv: { ...cv, content },
      photoUrl: "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
      fontCss: embeddedFontCss(content.theme.font),
      links: {
        pdfHref: "/cv.pdf",
        languages: [
          { lang: "vi", href: "/vi", current: true },
          { lang: "en", href: "/en", current: false },
        ],
      },
      updatedAt: 0,
    });
  }

  /** Các lỗi bố cục, mỗi lỗi kèm bề rộng xảy ra. */
  async function layoutProblems(html: string, widths: number[], touch: boolean, textScale = 1): Promise<string[]> {
    const viewport = (width: number) => ({ width, height: 800, isMobile: touch, hasTouch: touch });
    // Đổi giữa chế độ chạm và chuột thì trình duyệt nạp lại trang trắng, nên phải đặt trước khi đưa nội dung vào.
    await page.setViewport(viewport(widths[0]));
    await page.setContent(html, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const problems: string[] = [];
    for (const width of widths) {
      await page.setViewport(viewport(width));
      const found = await page.evaluate(findProblems, touch ? MIN_TOUCH : 0, textScale);
      problems.push(...found.map((problem) => `${width}px: ${problem}`));
    }
    return problems;
  }

  describe.each([
    ["nội dung thường", sampleCvVi],
    ["nội dung dài bất thường", stressCv],
  ])("%s", (_, cv) => {
    it.each(TEMPLATES)("mẫu %s không tràn ngang ở mọi bề rộng", async (template) => {
      const html = render(cv, template);
      expect(await layoutProblems(html, TOUCH_WIDTHS, true)).toEqual([]);
      expect(await layoutProblems(html, DESKTOP_WIDTHS, false)).toEqual([]);
    });
  });

  it.each(TEMPLATES)("mẫu %s không tràn ngang khi phóng chữ gấp đôi trên điện thoại nhỏ", async (template) => {
    expect(await layoutProblems(render(sampleCvVi, template), [320], true, 2)).toEqual([]);
  });

  it("phép đo này phát hiện được trang bị tràn và nút quá thấp", async () => {
    const broken = render(sampleCvVi, "classic").replace(
      "</style>",
      ".web .web-name{min-width:420px}.web .web-pdf{min-height:0;height:20px;padding:0}</style>",
    );
    const problems = (await layoutProblems(broken, [320], true)).join("\n");
    expect(problems).toContain("trang cuộn ngang");
    expect(problems).toContain("web-name");
    expect(problems).toContain("khó chạm");
  });
});

/** Chạy bên trong trang, nên không dùng được biến nào của tệp này. */
function findProblems(minTouch: number, textScale: number): string[] {
  const root = document.documentElement;
  root.style.fontSize = textScale === 1 ? "" : `${textScale * 100}%`;
  if (!document.querySelector("h1")?.textContent) return ["trang trống"];
  const viewport = root.clientWidth;
  const found: string[] = root.scrollWidth > viewport ? ["trang cuộn ngang"] : [];
  for (const element of document.body.querySelectorAll<HTMLElement>("*")) {
    const box = element.getBoundingClientRect();
    // Phần dành riêng cho trình đọc màn hình được thu về 1px.
    if (box.width <= 1 || box.height <= 1) continue;
    const name = `<${element.tagName.toLowerCase()} class="${element.className}">`;
    if (box.right > viewport + 1 || box.left < -1) found.push(`${name} thò ra ngoài màn hình`);
    if (element.tagName === "A" && box.height < minTouch && !element.closest(".web-body"))
      found.push(`${name} chỉ cao ${Math.round(box.height)}px, khó chạm`);
  }
  return found;
}
