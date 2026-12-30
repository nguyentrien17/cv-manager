import { describe, expect, it } from "vitest";
import { api, ApiError } from "../../src/admin/api";
import type { CvInput } from "../../src/cv/schema";
import type { ErrorCode } from "../../src/shared/api";
import { sampleCvEn, sampleCvVi, sampleProfile } from "../fixtures/sample";
import { connectAdmin, errorOf, testApp } from "./api-setup";
import { PNG } from "./store-photos";

async function adminApp() {
  const setup = await testApp();
  return { ...setup, owner: await connectAdmin(setup.app, setup.store) };
}

/** Chờ trang quản trị nhận được đúng lỗi này, trả về lỗi để xem thêm chi tiết. */
async function apiError(work: Promise<unknown>, code: ErrorCode): Promise<ApiError> {
  const error = await work.then(
    () => undefined,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(ApiError);
  expect((error as ApiError).code).toBe(code);
  return error as ApiError;
}

/** Bản sao của CV mẫu với liên kết ở dự án con đầu tiên được thay bằng `link`. */
function withProjectLink(link: string): CvInput {
  const cv = structuredClone(sampleCvVi);
  const section = cv.content.sections[2];
  if (section.kind === "entries") section.entries[0].children[0].link = link;
  return cv;
}

describe("trang quản trị làm việc với CV", () => {
  it("tạo, sửa, xem lịch sử, nhân bản, dịch, bỏ thùng rác, khôi phục, xoá hẳn", async () => {
    await adminApp();
    const created = await api.createCv({ ...sampleCvVi, groupId: null });
    expect(created).toMatchObject({ ...sampleCvVi, groupId: null, version: 1, deletedAt: null });
    expect(await api.listCvs()).toEqual([created]);

    const updated = await api.updateCv(created.id, { ...created, title: "Tên mới" });
    expect(updated).toMatchObject({ title: "Tên mới", version: 2 });
    const versions = await api.listVersions(created.id);
    expect(versions.map(({ version, title }) => [version, title])).toEqual([
      [2, "Tên mới"],
      [1, sampleCvVi.title],
    ]);
    expect((await api.getVersion(created.id, versions[1].id)).input.content).toEqual(created.content);

    const copy = await api.duplicateCv(created.id);
    expect(copy).toMatchObject({ title: "Tên mới (bản sao)", status: "draft", groupId: null });
    const english = await api.duplicateCv(created.id, { translateTo: "en" });
    const original = (await api.listCvs()).find((cv) => cv.id === created.id)!;
    expect(english).toMatchObject({ title: "Tên mới (English)", lang: "en", status: "draft" });
    expect(english.groupId).toBeTruthy();
    expect(original.groupId).toBe(english.groupId);

    expect((await api.trashCv(copy.id)).deletedAt).toEqual(expect.any(Number));
    expect(await api.restoreCv(copy.id)).toMatchObject({ deletedAt: null, status: "draft" });
    await api.trashCv(copy.id);
    expect(await api.deleteCvForever(copy.id)).toBeUndefined();
    expect((await api.listCvs()).map((cv) => cv.id)).not.toContain(copy.id);
  });

  it("hai thẻ cùng sửa: thẻ lưu sau được báo, bản của thẻ trước còn nguyên", async () => {
    await adminApp();
    const opened = await api.createCv(sampleCvVi);
    await api.updateCv(opened.id, { ...opened, title: "Thẻ một" });
    await apiError(api.updateCv(opened.id, { ...opened, title: "Thẻ hai" }), "version_conflict");
    expect((await api.listCvs())[0].title).toBe("Thẻ một");
  });

  it("đường dẫn đã có CV khác dùng", async () => {
    await adminApp();
    await api.createCv(sampleCvVi);
    const other = await api.createCv(sampleCvEn);
    const error = await apiError(api.createCv(sampleCvVi), "slug_taken");
    expect(error.fields.map((field) => field.path)).toEqual(["slug"]);
    await apiError(api.updateCv(other.id, { ...other, slug: sampleCvVi.slug }), "slug_taken");
  });

  it("CV hoặc bản lưu không có thì báo không tìm thấy, ở mọi thao tác", async () => {
    const { owner } = await adminApp();
    const work = [
      () => api.updateCv("khong-co", { ...sampleCvVi, version: 1 }),
      () => api.duplicateCv("khong-co"),
      () => api.trashCv("khong-co"),
      () => api.restoreCv("khong-co"),
      () => api.deleteCvForever("khong-co"),
      () => api.listVersions("khong-co"),
      () => api.getVersion("khong-co", "khong-co"),
    ];
    for (const run of work) await apiError(run(), "not_found");
    for (const path of ["", "/pdf", "/a4"])
      expect((await errorOf(await owner.get(`/api/admin/cvs/khong-co${path}`))).code).toBe("not_found");
  });
});

describe("dữ liệu CV không hợp lệ", () => {
  it("chỉ đúng ô sai bằng tiếng Việt", async () => {
    await adminApp();
    const cases: [CvInput, string, RegExp][] = [
      [{ ...sampleCvVi, title: "  " }, "title", /không được để trống/],
      [{ ...sampleCvVi, slug: "Có Dấu" }, "slug", /chữ thường không dấu/],
      [{ ...sampleCvVi, notes: "x".repeat(4001) }, "notes", /Tối đa 4000 ký tự/],
      [withProjectLink("example.com"), "content.sections.2.entries.0.children.0.link", /http:\/\//],
    ];
    for (const [input, path, message] of cases) {
      const error = await apiError(api.createCv(input), "invalid");
      expect(error.fields).toEqual([{ path, message: expect.stringMatching(message) }]);
      expect(error.message).toMatch(message);
    }
    expect(await api.listCvs()).toEqual([]);
  });

  it.each([
    "javascript:alert(1)",
    "JavaScript:alert(1)",
    " javascript:alert(1)",
    "java\nscript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:x",
    "//trang-la.example",
    'https://example.com/"onmouseover="alert(1)',
  ])("từ chối liên kết %j", async (link) => {
    await adminApp();
    await apiError(api.createCv(withProjectLink(link)), "invalid");
    await apiError(api.updateProfile({ ...sampleProfile, links: [{ id: "a", label: "x", url: link }] }), "invalid");
  });

  it("thân yêu cầu không phải JSON, hoặc JSON không phải một CV", async () => {
    const { owner } = await adminApp();
    for (const body of ["", "{", "null", "[]", '"x"', "1"]) {
      const response = await owner.send("/api/admin/cvs", { method: "POST", body });
      expect(await errorOf(response), body).toMatchObject({ status: 422, code: "invalid" });
    }
  });

  it("không cho gửi kèm các giá trị do máy chủ quản lý", async () => {
    await adminApp();
    const forged = { ...sampleCvVi, id: "tu-dat", version: 99, createdAt: 1, updatedAt: 1, deletedAt: 1 };
    const cv = await api.createCv(forged);
    expect(cv).toMatchObject({ version: 1, deletedAt: null });
    expect(cv.id).not.toBe("tu-dat");
    expect(cv.createdAt).toBeGreaterThan(1);
  });
});

describe("tải CV từ trang quản trị", () => {
  async function appWithPhoto() {
    const setup = await adminApp();
    const photoId = await setup.store.savePhoto(PNG, "image/png");
    const profile = await setup.store.saveProfile({ ...sampleProfile, photoId, pdfOnly: ["address", "dob", "photo"] });
    return { ...setup, profile, cv: await api.createCv({ ...sampleCvVi, status: "draft" }) };
  }

  it("PDF của chủ trang có đủ thông tin riêng và tải về đúng tên", async () => {
    const { owner, printed, profile, cv } = await appWithPhoto();
    const response = await owner.get(`/api/admin/cvs/${cv.id}/pdf`);
    expect(response.headers.get("Content-Type")).toBe("application/pdf");
    expect(response.headers.get("Content-Disposition")).toBe(
      'attachment; filename="CV_TranThiMau_LapTrinhVienWeb.pdf"',
    );
    expect(printed).toHaveLength(1);
    expect(printed[0]).toMatchObject({ profile, surface: "pdf", photo: { mime: "image/png" } });
  });

  it("bản A4 tự in chứa sẵn ảnh, phông và thông tin riêng, nhưng không có ghi chú", async () => {
    const { owner, cv } = await appWithPhoto();
    const response = await owner.get(api.printUrl(cv.id));
    const html = await response.text();
    expect(response.headers.get("Content-Security-Policy")).toMatch(/default-src 'none'.*img-src data:.*font-src data:/);
    const photo = `src="data:image/png;base64,${Buffer.from(PNG).toString("base64")}"`;
    const expected = [sampleProfile.dob, sampleProfile.addressVi, photo, 'src: url("data:font/ttf;base64,'];
    expect(expected.filter((text) => !html.includes(text))).toEqual([]);
    // CSP của trang này chỉ cho phép data:, nên trỏ tới tệp khác là mất ảnh hoặc phông khi in.
    expect(html.match(/url\(["']?(?!["']?data:)|src="(?!data:)|<script|<link/g)).toBeNull();
    expect(html.includes("GHI-CHU-RIENG")).toBe(false);
  });
});
