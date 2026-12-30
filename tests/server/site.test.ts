import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { CvRecord, Profile } from "../../src/cv/schema";
import { pdfFileName } from "../../src/cv/text";
import type { Settings } from "../../src/shared/api";
import { createApp } from "../../src/server/app";
import { readConfig } from "../../src/server/config";
import { fontFiles } from "../../src/server/fonts";
import { buildSite } from "../../src/server/site";
import type { PdfService } from "../../src/server/types";
import { sampleCvEn, sampleCvVi, sampleProfile } from "../fixtures/sample";
import { fakeStore, record } from "./site-fake-store";

const vi_ = record(sampleCvVi);
const en = record(sampleCvEn);
const photo = { id: "anh", mime: "image/jpeg", bytes: Buffer.from("ANH-CHAN-DUNG") };

function fakePdf() {
  const cvPdf = vi.fn<PdfService["cvPdf"]>(async ({ profile, cv }) => ({
    bytes: Buffer.from(`%PDF ${cv.slug}`),
    fileName: pdfFileName(profile, cv.content.headline),
  }));
  return { cvPdf, browserInfo: () => ({ found: true, name: "" }), close: async () => {} } satisfies PdfService;
}

async function build(cvs: CvRecord[], options: { settings?: Partial<Settings>; profile?: Partial<Profile> } = {}) {
  const pdf = fakePdf();
  const store = fakeStore({
    cvs,
    photos: [photo],
    profile: { ...sampleProfile, photoId: photo.id, ...options.profile },
    settings: { defaultCvId: null, publicBaseUrl: "", ...options.settings },
  });
  const files = new Map((await buildSite({ store, pdf })).map((file) => [file.path, Buffer.from(file.bytes)]));
  const text = (name: string) => files.get(name)!.toString();
  return { files, text, pdf, store, paths: [...files.keys()] };
}

/** Mọi địa chỉ mà một trang HTML nhắc tới: liên kết, ảnh, phông trong CSS. */
function references(html: string): string[] {
  const attributes = [...html.matchAll(/<(?!meta)[^>]*? (?:href|src)="([^"]*)"/g)].map((match) => match[1]);
  const css = [...html.matchAll(/url\((?:&quot;|")?([^")&]+)/g)].map((match) => match[1]);
  return [...attributes, ...css];
}
const isOutside = (href: string) => /^(https?:|mailto:|tel:)/.test(href);

/** Khối của một đường dẫn trong tệp _headers. */
function headersOf(file: string, rule: string): Record<string, string> {
  const block = file.split("\n\n").find((part) => part.split("\n")[0] === rule);
  return Object.fromEntries((block ?? "").split("\n").slice(1).filter(Boolean).map((line) => line.trim().split(/: (.*)/s)));
}

describe("trang tĩnh", () => {
  it("mọi liên kết, ảnh và phông đều trỏ tới tệp có thật, dù đặt ở đâu", async () => {
    const { files, text, paths } = await build([vi_, en], { settings: { defaultCvId: vi_.id } });
    for (const page of paths.filter((name) => name.endsWith(".html"))) {
      const inside = references(text(page)).filter((href) => !isOutside(href));
      if (page !== "404.html") expect(inside.length, page).toBeGreaterThan(10);
      for (const href of inside) {
        // Bắt đầu bằng "/" thì hỏng khi trang nằm trong thư mục con hoặc mở từ ổ đĩa.
        expect(href, page).not.toMatch(/^\//);
        const target = path.posix.join(path.posix.dirname(page), href);
        expect(files.has(target), `${page} → ${href}`).toBe(true);
      }
    }
  });

  it("có đủ trang, PDF, ảnh, và chỉ những phông đang dùng", async () => {
    const serif = record({ ...sampleCvEn, content: { ...sampleCvEn.content, theme: { ...sampleCvEn.content.theme, font: "source-serif" } } });
    const { paths, files } = await build([vi_, serif]);
    expect(paths).toEqual(
      expect.arrayContaining([
        "index.html",
        "404.html",
        "robots.txt",
        "favicon.svg",
        "_headers",
        "cv/lap-trinh-vien-web/index.html",
        "cv/lap-trinh-vien-web/CV_TranThiMau_LapTrinhVienWeb.pdf",
        "cv/web-developer/index.html",
        "cv/web-developer/CV_TranThiMau_WebDeveloper.pdf",
        "assets/photo.jpg",
      ]),
    );
    expect(files.get("assets/photo.jpg")).toEqual(photo.bytes);
    const fonts = paths.filter((name) => name.startsWith("fonts/"));
    expect(fonts.sort()).toEqual([...fontFiles("be-vietnam"), ...fontFiles("source-serif")].map((name) => `fonts/${name}`).sort());
  });

  it("không để lộ ghi chú, ngày sinh, địa chỉ, bản nháp, thùng rác hay bản dịch chưa công khai", async () => {
    const draft = record({ ...sampleCvEn, slug: "ban-nhap-bi-mat", title: "BAN-NHAP", status: "draft", content: { ...sampleCvEn.content, headline: "DRAFT-HEADLINE" } });
    const trashed = record({ ...sampleCvVi, slug: "da-xoa-bi-mat", title: "DA-XOA", content: { ...sampleCvVi.content, headline: "TRASHED-HEADLINE" } }, { deletedAt: 1 });
    const other = record({ ...sampleCvVi, slug: "nhan-vien-it", title: "Nhân viên IT", groupId: null, notes: "LUONG-MONG-MUON" });
    // Bản nháp là bản dịch cùng nhóm với CV công khai: dễ lọt ra nhất, qua nút chuyển ngôn ngữ.
    const { files, pdf } = await build([vi_, draft, trashed, other], {
      settings: { defaultCvId: draft.id, publicBaseUrl: "https://example.com" },
    });
    const secrets = [
      "GHI-CHU-RIENG",
      "LUONG-MONG-MUON",
      sampleProfile.dob,
      sampleProfile.addressVi,
      sampleProfile.addressEn,
      ...["ban-nhap-bi-mat", "BAN-NHAP", "DRAFT-HEADLINE", "da-xoa-bi-mat", "DA-XOA", "TRASHED-HEADLINE"],
    ];
    const everything = [...files].map(([name, bytes]) => name + bytes.toString("utf8")).join("\n");
    const sentToPdf = JSON.stringify(pdf.cvPdf.mock.calls);
    for (const secret of secrets) {
      expect(everything).not.toContain(secret);
      expect(sentToPdf).not.toContain(secret);
    }
    expect(pdf.cvPdf.mock.calls.map(([input]) => [input.cv.slug, input.surface])).toEqual([
      ["lap-trinh-vien-web", "web"],
      ["nhan-vien-it", "web"],
    ]);
    // Phép thử có ý nghĩa: thứ được phép hiện vẫn còn nguyên.
    expect(everything).toContain(sampleProfile.phone);
  });

  it("ảnh chỉ có mặt khi trang công khai được phép hiện nó", async () => {
    const hidden = record({ ...sampleCvVi, content: { ...sampleCvVi.content, show: { ...sampleCvVi.content.show, photo: false } } });
    for (const { files, pdf } of [await build([hidden]), await build([vi_], { profile: { pdfOnly: ["photo"] } })]) {
      expect([...files.keys()].filter((name) => name.startsWith("assets/"))).toEqual([]);
      expect([...files.values()].some((bytes) => bytes.includes("ANH-CHAN-DUNG"))).toBe(false);
      expect(pdf.cvPdf.mock.calls[0][0].photo).toBeNull();
    }
  });

  it("trang gốc là bản thật của CV mặc định khi CV đó đang công khai", async () => {
    const { text } = await build([vi_, en], { settings: { defaultCvId: en.id, publicBaseUrl: "https://example.com" } });
    expect(text("index.html")).toContain("Mau Tran");
    expect(text("index.html")).toContain('href="cv/web-developer/CV_TranThiMau_WebDeveloper.pdf"');
    // Hai trang cùng nội dung: chỉ cho máy tìm kiếm biết trang nào là chính.
    expect(text("index.html")).toContain('<link rel="canonical" href="https://example.com/cv/web-developer/"/>');
  });

  it("chưa chọn CV mặc định, hoặc CV đó không công khai, thì trang gốc không nhắc tên ai hay CV nào", async () => {
    const draft = record({ ...sampleCvEn, status: "draft" });
    for (const defaultCvId of [null, draft.id, "khong-ton-tai"]) {
      const { text } = await build([vi_, draft], { settings: { defaultCvId } });
      for (const name of ["Trần", "Mau Tran", "lap-trinh-vien-web", "web-developer", "Lập trình viên"])
        expect(text("index.html")).not.toContain(name);
    }
  });

  it("404.html dùng được ở mọi cấp thư mục vì không cần tệp nào khác", async () => {
    const { text } = await build([vi_]);
    expect(references(text("404.html"))).toEqual([]);
    expect(text("404.html")).toContain("Không tìm thấy trang này");
  });

  it("địa chỉ cho máy tìm kiếm dùng tên miền đã cài đặt, kể cả khi trang nằm trong thư mục con", async () => {
    const site = "https://example.github.io/cv";
    const { text } = await build([vi_, en], { settings: { publicBaseUrl: site } });
    const page = text("cv/web-developer/index.html");
    expect(page).toContain(`<link rel="canonical" href="${site}/cv/web-developer/"/>`);
    expect(page).toContain(`<link rel="alternate" hrefLang="vi" href="${site}/cv/lap-trinh-vien-web/"/>`);
    expect(page).toContain(`<link rel="alternate" hrefLang="en" href="${site}/cv/web-developer/"/>`);
    // Nút chuyển ngôn ngữ cho người xem vẫn là liên kết tương đối.
    expect(page).toContain('href="../../cv/lap-trinh-vien-web/index.html"');

    const unnamed = (await build([vi_, en])).text("cv/web-developer/index.html");
    expect(unnamed).not.toMatch(/rel="(canonical|alternate)"/);
  });

  it("tiêu đề bảo mật trong _headers giống hệt trang đang chạy", async () => {
    const { text, store, pdf } = await build([vi_]);
    const app = createApp({ store, pdf, config: readConfig({}) });
    const live = async (url: string) => (await app.request(url)).headers;
    const page = await live("/cv/lap-trinh-vien-web");
    const all = headersOf(text("_headers"), "/*");
    expect(Object.keys(all).length).toBeGreaterThanOrEqual(3);
    for (const [name, value] of Object.entries(all)) expect(page.get(name), name).toBe(value);
    for (const rule of ["/", "/index.html", "/404.html", "/cv/:slug/", "/cv/:slug/index.html"])
      expect(headersOf(text("_headers"), rule)["Content-Security-Policy"], rule).toBe(page.get("Content-Security-Policy"));

    // PDF không bị gắn CSP, ở cả hai nơi.
    const file = await live("/cv/lap-trinh-vien-web/CV_TranThiMau_LapTrinhVienWeb.pdf");
    expect(file.get("Content-Type")).toBe("application/pdf");
    expect(file.get("Content-Security-Policy")).toBeNull();
    expect(all).not.toHaveProperty("Content-Security-Policy");
    expect(headersOf(text("_headers"), "/fonts/*")["Cache-Control"]).toContain("immutable");
  });

  it("CV không cho tìm kiếm thì cả trang lẫn PDF báo noindex; _headers không kể tên CV nếu không cần", async () => {
    const noindex = { "X-Robots-Tag": "noindex" };
    const hiddenOnly = (await build([vi_, en], { settings: { defaultCvId: vi_.id } })).text("_headers");
    expect(headersOf(hiddenOnly, "/cv/*")).toEqual(noindex);
    for (const home of ["/", "/index.html"]) expect(headersOf(hiddenOnly, home)).toMatchObject(noindex);
    // Cloudflare Pages chỉ giữ khối cuối của mỗi đường dẫn: tách làm hai khối là trang gốc mất CSP.
    const rules = hiddenOnly.split("\n").filter((line) => line.startsWith("/"));
    expect(new Set(rules).size).toBe(rules.length);
    expect(hiddenOnly).not.toContain("lap-trinh-vien-web");

    const indexed = record({ ...sampleCvEn, indexable: true });
    const mixed = await build([vi_, indexed], { settings: { defaultCvId: indexed.id } });
    expect(headersOf(mixed.text("_headers"), "/cv/lap-trinh-vien-web/*")).toEqual(noindex);
    expect(mixed.text("_headers").match(/noindex/g)).toHaveLength(1);
    expect(mixed.text("cv/web-developer/index.html")).not.toContain("noindex");
    expect(mixed.text("cv/lap-trinh-vien-web/index.html")).toContain("noindex");
    // Chặn trong robots.txt thì máy tìm kiếm không đọc được chữ noindex.
    expect(mixed.text("robots.txt")).not.toMatch(/^Disallow: ?\/./m);
  });

  it("chưa có CV nào công khai thì báo rõ thay vì xuất một trang trống", async () => {
    await expect(build([record({ ...sampleCvVi, status: "draft" })])).rejects.toMatchObject({ code: "nothing_published" });
  });
});
