import { describe, expect, it, vi } from "vitest";
import type { CvInput, Profile } from "../../src/cv/schema";
import { AppError } from "../../src/server/errors";
import { sampleCvEn, sampleCvVi, sampleProfile } from "../fixtures/sample";
import { browser, ownerBrowser, testApp } from "./api-setup";
import { PNG } from "./store-photos";

const PAGE = `/cv/${sampleCvVi.slug}`;
const PDF = `${PAGE}/CV_TranThiMau_LapTrinhVienWeb.pdf`;

/** Ứng dụng có một hồ sơ kèm ảnh và các CV đã cho; người xem không đăng nhập. */
async function siteWith(cvs: CvInput[], profile: Partial<Profile> = {}) {
  const setup = await testApp();
  const photoId = await setup.store.savePhoto(PNG, "image/png");
  await setup.store.saveProfile({ ...sampleProfile, photoId, ...profile });
  const records = [];
  for (const cv of cvs) records.push(await setup.store.createCv(cv));
  return { ...setup, records, photoId, visitor: browser(setup.app) };
}

const snapshot = async (response: Response) => ({
  status: response.status,
  headers: Object.fromEntries(response.headers),
  body: await response.text(),
});

describe("ai mở được trang CV", () => {
  it("bản nháp, CV đã xoá và đường dẫn không có trả lời giống hệt nhau", async () => {
    const draft: CvInput = { ...sampleCvVi, slug: "ban-nhap", status: "draft" };
    const { visitor, store, records, photoId } = await siteWith([draft, { ...sampleCvVi, slug: "da-xoa" }]);
    await store.trashCv(records[1].id);
    for (const rest of ["", "/", `/photo?v=${photoId}`, "/CV_TranThiMau_LapTrinhVienWeb.pdf", "/ten-khac.pdf"]) {
      const answers = [];
      for (const slug of ["ban-nhap", "da-xoa", "khong-co"]) {
        const { status, headers, body } = await snapshot(await visitor.get(`/cv/${slug}${rest}`));
        answers.push(JSON.stringify({ status, headers, body }).replaceAll(slug, "…"));
      }
      expect(answers[0], rest).toBe(answers[2]);
      expect(answers[1], rest).toBe(answers[2]);
    }
    const page = await snapshot(await visitor.get("/cv/ban-nhap"));
    expect(page.status).toBe(404);
    expect(page.body).toContain("Không tìm thấy trang này");
  });

  it("chủ trang đang đăng nhập xem trước được bản nháp, có dòng nhắc và không bị lưu đệm", async () => {
    const { app, store, photoId } = await siteWith([{ ...sampleCvVi, status: "draft", indexable: true }]);
    const owner = await ownerBrowser(app, store);
    const page = await owner.get(PAGE);
    expect(page.status).toBe(200);
    expect(page.headers.get("Cache-Control")).toBe("no-store");
    expect(page.headers.get("X-Robots-Tag")).toBe("noindex");
    expect(await page.text()).toContain("Bản nháp: chỉ mình bạn xem được");
    expect((await owner.get(PDF)).status).toBe(200);
    expect((await owner.get(`${PAGE}/photo?v=${photoId}`)).status).toBe(200);

    owner.cookies.set("cv_session", "het-han");
    expect((await owner.get(PAGE)).status).toBe(404);
  });

  it("CV công khai không có dòng nhắc, kể cả khi chủ trang xem", async () => {
    const { app, store, visitor } = await siteWith([sampleCvVi]);
    const seen = await (await visitor.get(PAGE)).text();
    expect(seen).toContain("Trần Thị Mẫu");
    expect(seen).not.toContain("Bản nháp");
    expect(await (await (await ownerBrowser(app, store)).get(PAGE)).text()).toBe(seen);
  });

  it("liên kết có dấu / ở cuối, như trên trang tĩnh, vẫn mở được", async () => {
    const { visitor } = await siteWith([sampleCvVi]);
    const response = await visitor.get(`${PAGE}/`);
    // Chuyển hướng tạm thời: trang tĩnh chuyển theo chiều ngược lại, trình duyệt nhớ cả hai thì lặp vô tận.
    expect([response.status, response.headers.get("Location")]).toEqual([302, PAGE]);
  });
});

describe("địa chỉ gốc", () => {
  it("chuyển tới CV mặc định khi CV đó công khai", async () => {
    const { visitor, store, records } = await siteWith([sampleCvVi]);
    await store.saveSettings({ defaultCvId: records[0].id, publicBaseUrl: "" });
    const response = await visitor.get("/");
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe(PAGE);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("nếu không thì hiện lời nhắn chung, không để lộ là có CV nào", async () => {
    const { visitor, store, records } = await siteWith([{ ...sampleCvVi, status: "draft" }, sampleCvEn]);
    const neutral = await snapshot(await visitor.get("/"));
    expect(neutral.status).toBe(200);
    expect(neutral.body).not.toMatch(/Thị Mẫu|Mau Tran|web-developer|lap-trinh/);
    await store.saveSettings({ defaultCvId: records[0].id, publicBaseUrl: "" });
    expect(await snapshot(await visitor.get("/"))).toEqual(neutral);
    await store.trashCv(records[0].id);
    expect(await snapshot(await visitor.get("/"))).toEqual(neutral);
  });
});

describe("liên kết giữa các bản dịch", () => {
  const cvLinks = (html: string) => [...new Set(html.match(/\/cv\/[\w-]+(?=")/g))];

  it("chỉ dẫn tới bản dịch đang công khai của cùng CV", async () => {
    const { visitor, store, records } = await siteWith([
      sampleCvVi,
      sampleCvEn,
      { ...sampleCvVi, slug: "ho-tro-it", groupId: "it" },
      { ...sampleCvEn, slug: "it-support", groupId: "it" },
      { ...sampleCvEn, slug: "khong-nhom", groupId: null },
    ]);
    const page = async () => (await visitor.get(PAGE)).text();
    expect(cvLinks(await page())).toEqual([PAGE, "/cv/web-developer"]);
    await store.updateCv(records[1].id, { ...records[1], status: "draft" });
    expect(cvLinks(await page())).toEqual([]);
    expect(await page()).not.toContain("web-developer");
  });

  it("địa chỉ công khai được dùng cho máy tìm kiếm, còn liên kết bấm được vẫn ở trên máy chủ này", async () => {
    const { visitor, store } = await siteWith([sampleCvVi, sampleCvEn]);
    expect(await (await visitor.get(PAGE)).text()).not.toContain('rel="canonical"');
    await store.saveSettings({ defaultCvId: null, publicBaseUrl: "https://mau.example.com" });
    const html = await (await visitor.get(PAGE)).text();
    expect(html).toContain(`<link rel="canonical" href="https://mau.example.com${PAGE}"/>`);
    expect(html).toContain('<link rel="alternate" hrefLang="en" href="https://mau.example.com/cv/web-developer"/>');
    expect(html).toContain('<a href="/cv/web-developer"');
  });
});

describe("tiêu đề trả lời", () => {
  it("cấm tìm kiếm lập chỉ mục trừ khi CV cho phép, ở cả trang và PDF", async () => {
    const { visitor, store, records } = await siteWith([sampleCvVi]);
    const read = async () => {
      const [page, pdf] = [await visitor.get(PAGE), await visitor.get(PDF)];
      const meta = (await page.text()).includes('<meta name="robots" content="noindex');
      return [page.headers.get("X-Robots-Tag"), pdf.headers.get("X-Robots-Tag"), meta];
    };
    expect(await read()).toEqual(["noindex", "noindex", true]);
    await store.updateCv(records[0].id, { ...records[0], indexable: true });
    expect(await read()).toEqual([null, null, false]);
  });

  it("trang công khai không chạy được mã nào và không gọi ra ngoài", async () => {
    const { visitor } = await siteWith([sampleCvVi]);
    for (const path of [PAGE, "/", "/khong-co"]) {
      const { headers } = await visitor.get(path);
      const policy = headers.get("Content-Security-Policy");
      expect(policy).toContain("default-src 'none'");
      expect(policy).not.toMatch(/script-src|http|\*/);
      expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(headers.get("Referrer-Policy")).toBe("same-origin");
      expect(headers.get("Set-Cookie")).toBeNull();
    }
  });

  it("máy chủ lỗi thì người xem chỉ thấy lời xin lỗi chung", async () => {
    const { visitor, store, pdf } = await siteWith([sampleCvVi]);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(pdf, "cvPdf").mockRejectedValue(new AppError("no_browser", "Máy này chưa có Chrome. Hãy cài Chrome."));
    const noBrowser = await snapshot(await visitor.get(PDF));
    expect(noBrowser.status).toBe(503);
    expect(noBrowser.body).toContain("Tạm thời chưa mở được trang này");
    expect(noBrowser.body).not.toContain("cài Chrome");
    expect(noBrowser.headers["cache-control"]).toBe("no-store");

    vi.spyOn(store, "getProfile").mockRejectedValue(new Error("SQLITE_IOERR ở D:/bi-mat"));
    const broken = await snapshot(await visitor.get(PAGE));
    expect(broken.status).toBe(500);
    expect(broken.body).not.toMatch(/SQLITE|bi-mat/);
    log.mockRestore();
  });
});

describe("PDF và ảnh", () => {
  it("nút tải trong trang mở được PDF, xem ngay trong trình duyệt", async () => {
    const { visitor } = await siteWith([sampleCvVi]);
    const href = /<a class="web-pdf" href="([^"]+)"/.exec(await (await visitor.get(PAGE)).text())?.[1];
    expect(href).toBe(PDF);
    const response = await visitor.get(PDF);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/pdf");
    expect(response.headers.get("Content-Disposition")).toBe('inline; filename="CV_TranThiMau_LapTrinhVienWeb.pdf"');
    // CSP chặn luôn trình xem PDF của Chrome.
    expect(response.headers.get("Content-Security-Policy")).toBeNull();
  });

  it("liên kết PDF cũ chuyển sang tên mới sau khi đổi vị trí ứng tuyển", async () => {
    const { visitor, store, records, printed } = await siteWith([sampleCvVi]);
    const content = { ...sampleCvVi.content, headline: "Kỹ sư Phần mềm" };
    await store.updateCv(records[0].id, { ...records[0], content });
    const response = await visitor.get(PDF);
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe(`${PAGE}/CV_TranThiMau_KySuPhanMem.pdf`);
    expect(printed).toEqual([]);
    expect((await visitor.get(response.headers.get("Location")!)).status).toBe(200);
  });

  it("ảnh hiện trên trang và tải được", async () => {
    const { visitor, photoId } = await siteWith([sampleCvVi]);
    const src = `${PAGE}/photo?v=${photoId}`;
    expect(await (await visitor.get(PAGE)).text()).toContain(`<img src="${src}"`);
    const response = await visitor.get(src);
    expect(response.headers.get("Content-Type")).toBe("image/png");
    // Máy chủ trung gian không được giữ bản sao, vì chủ trang có thể ẩn ảnh bất cứ lúc nào.
    expect(response.headers.get("Cache-Control")).toMatch(/^private/);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(PNG);
    expect((await visitor.get(`${PAGE}/photo?v=cu`)).headers.get("Cache-Control")).toBe("no-cache");
  });

  it("mẫu Harvard không in ảnh thì cũng không cho tải ảnh", async () => {
    const content = { ...sampleCvVi.content, theme: { ...sampleCvVi.content.theme, template: "harvard" as const } };
    const { visitor, photoId } = await siteWith([{ ...sampleCvVi, content }]);
    expect((await visitor.get(`${PAGE}/photo?v=${photoId}`)).status).toBe(404);
  });

  it.each([
    ["ảnh chỉ dành cho PDF", { pdfOnly: ["photo"] }, {}],
    ["CV này không dùng ảnh", {}, { photo: false }],
    ["hồ sơ không có ảnh", { photoId: null }, {}],
  ] as const)("đóng địa chỉ ảnh khi %s", async (_name, profile, show) => {
    const content = { ...sampleCvVi.content, show: { ...sampleCvVi.content.show, ...show } };
    const { visitor, photoId, printed } = await siteWith([{ ...sampleCvVi, content }], profile as Partial<Profile>);
    const unknown = await snapshot(await visitor.get("/cv/khong-co/photo"));
    expect(await snapshot(await visitor.get(`${PAGE}/photo?v=${photoId}`))).toEqual(unknown);
    const html = await (await visitor.get(PAGE)).text();
    expect(html).not.toMatch(/<img|\/photo/);
    expect(html).not.toContain(photoId);
    await visitor.get(PDF);
    expect(printed[0].photo).toBeNull();
    expect(JSON.stringify(printed)).not.toContain(photoId);
  });
});
