import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CvWebPage, type WebLinks } from "@/cv/render/CvWebPage";
import { renderMessageHtml, renderWebHtml } from "@/cv/render/html";
import { type CvInput, cvInputSchema, type Profile, TEMPLATES } from "@/cv/schema";
import { sampleCvVi, sampleProfile, stressCv } from "../fixtures/sample";

const profile: Profile = { ...sampleProfile, photoId: "anh" };
const BOTH_LANGUAGES: WebLinks = {
  pdfHref: "/cv/lap-trinh-vien-web/Tran-Thi-Mau.pdf",
  languages: [
    { lang: "vi", href: "/cv/lap-trinh-vien-web", current: true },
    { lang: "en", href: "/cv/web-developer", current: false },
  ],
};

const markup = (cv: CvInput, options: { profile?: Profile; links?: WebLinks } = {}) =>
  renderToStaticMarkup(
    <CvWebPage
      profile={options.profile ?? profile}
      content={cv.content}
      lang={cv.lang}
      photoUrl="/cv/x/photo"
      links={options.links ?? BOTH_LANGUAGES}
      updatedAt={Date.UTC(2026, 11, 29, 18)}
    />,
  );
const withTemplate = (cv: CvInput, template: (typeof TEMPLATES)[number]): CvInput => ({
  ...cv,
  content: { ...cv.content, theme: { ...cv.content.theme, template } },
});
const page = (cv: CvInput, extra: Partial<Parameters<typeof renderWebHtml>[0]> = {}) =>
  renderWebHtml({ profile, cv, photoUrl: null, fontCss: "", links: BOTH_LANGUAGES, updatedAt: 0, ...extra });
const cvWith = (sections: unknown[]): CvInput =>
  cvInputSchema.parse({ ...sampleCvVi, content: { ...sampleCvVi.content, sections } });

describe("CvWebPage", () => {
  it.each(TEMPLATES)("mẫu %s không lộ địa chỉ, ngày sinh và ghi chú riêng", (template) => {
    const html = markup(withTemplate(sampleCvVi, template));
    expect(html).toContain("0900 000 000");
    for (const secret of ["01/01/2000", "Quận Mẫu", "GHI-CHU-RIENG"]) expect(html).not.toContain(secret);
  });

  it("ẩn từng thông tin mà chủ CV chọn chỉ in trong PDF", () => {
    const html = markup(sampleCvVi, { profile: { ...profile, pdfOnly: ["phone", "email", "photo", "address", "dob"] } });
    for (const secret of ["0900", "mau.tran", "<img"]) expect(html).not.toContain(secret);
    expect(html).toContain("github.com/example");
  });

  it("không có JavaScript và thoát mọi ký tự HTML trong nội dung", () => {
    const html = page(stressCv);
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/\son[a-z]+=/i);
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });

  it("liên kết ra ngoài không để trang đích biết đường dẫn của CV", () => {
    const external = markup(sampleCvVi).match(/<a [^>]*href="https:[^>]*>/g) ?? [];
    expect(external.length).toBeGreaterThan(2);
    for (const link of external) expect(link).toContain('rel="noopener noreferrer"');
  });

  it("chỉ hiện nút đổi ngôn ngữ khi có từ hai bản, và đánh dấu bản đang xem", () => {
    const html = markup(sampleCvVi);
    expect(html).toMatch(/<a href="\/cv\/lap-trinh-vien-web"[^>]*aria-current="page"[^>]*>VI</);
    expect(html).toMatch(/<a href="\/cv\/web-developer"(?![^>]*aria-current)[^>]*>EN</);
    const alone = { ...BOTH_LANGUAGES, languages: BOTH_LANGUAGES.languages.slice(0, 1) };
    expect(markup(sampleCvVi, { links: alone })).not.toContain("web-langs");
  });

  it("cấp tiêu đề không nhảy cóc, kể cả khi mục hoặc công việc không có tên", () => {
    const entry = { id: "e", title: "Công việc", children: [{ id: "c", title: "Dự án" }] };
    const cv = cvWith([
      { id: "1", kind: "entries", title: "Kinh nghiệm", entries: [entry] },
      { id: "2", kind: "entries", title: "", entries: [entry] },
      { id: "3", kind: "entries", title: "Khác", entries: [{ ...entry, title: "" }] },
    ]);
    const levels = [...markup(cv).matchAll(/<h([1-6])/g)].map((match) => Number(match[1]));
    expect(levels[0]).toBe(1);
    levels.slice(1).forEach((level, index) => expect(level - levels[index], `h${level}`).toBeLessThanOrEqual(1));
    expect(levels.filter((level) => level === 1)).toHaveLength(1);
  });

  it("danh sách kỹ năng giữ nguyên chữ, dấu phẩy và phần in đậm vắt qua nhiều mục", () => {
    const items = "**React, Vue**, Node.js (Express, Hono), chẩn đoán và sửa chữa máy tính; máy in";
    const html = markup(cvWith([{ id: "1", kind: "skills", title: "Kỹ năng", groups: [{ id: "g", name: "Web", items }] }]));
    const list = html.slice(html.indexOf("web-items"), html.indexOf("</li>", html.indexOf("web-items")));
    expect(list.replace(/^[^>]*>/, "").replace(/<[^>]+>/g, "")).toBe(items.replaceAll("**", ""));
    expect(list).toContain("<strong>React</strong>");
    expect(list).toContain("<strong>Vue</strong>");
  });

  it("ngày cập nhật tính theo giờ Việt Nam", () => {
    // 18 giờ UTC ngày 29 đã là 1 giờ sáng ngày 30 ở Việt Nam.
    expect(markup(sampleCvVi)).toContain("30/12/2026");
  });
});

describe("renderWebHtml", () => {
  it("mặc định không cho máy tìm kiếm lập chỉ mục; bản nháp thì không bao giờ", () => {
    const noindex = 'content="noindex, nofollow"';
    expect(page(sampleCvVi)).toContain(noindex);
    expect(page({ ...sampleCvVi, indexable: true })).not.toContain(noindex);
    expect(page({ ...sampleCvVi, indexable: true, status: "draft" })).toContain(noindex);
  });

  it("có tiêu đề, mô tả và địa chỉ chuẩn để dán liên kết vào Zalo, Messenger", () => {
    const html = page(sampleCvVi, { canonical: "https://vi-du.dev/cv/lap-trinh-vien-web" });
    expect(html).toContain("<title>Trần Thị Mẫu – Lập trình viên Web</title>");
    expect(html).toContain('<link rel="canonical" href="https://vi-du.dev/cv/lap-trinh-vien-web"/>');
    const description = html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    expect(description).toMatch(/^Lập trình viên web với 2 năm kinh nghiệm/);
    expect(description.length).toBeLessThanOrEqual(181);
  });

  it("không đưa chú thích trong tệp CSS ra trang công khai", () => {
    const html = page(sampleCvVi);
    expect(html).toContain(".web-name");
    expect(html).not.toContain("/*");
  });

  it("trang báo ngắn thoát ký tự HTML", () => {
    expect(renderMessageHtml({ title: "<b>", message: "a & b", fontCss: "" })).toContain("<h1>&lt;b&gt;</h1>");
  });
});
