import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it, vi } from "vitest";
import { api } from "../../src/admin/api";
import type { BackupFile } from "../../src/shared/api";
import { sampleCvEn, sampleCvVi, sampleProfile } from "../fixtures/sample";
import { connectAdmin, errorOf, testApp } from "./api-setup";
import { GIF, JPEG, PNG, SVG, WEBP } from "./store-photos";

async function adminApp() {
  const setup = await testApp();
  return { ...setup, owner: await connectAdmin(setup.app, setup.store) };
}

/** Hứng tệp mà trang quản trị lưu xuống máy, vì môi trường kiểm thử không có trình duyệt. */
function catchDownloads() {
  const files: Blob[] = [];
  vi.stubGlobal("document", {
    createElement: () => ({ click() {}, remove() {} }),
    body: { append() {} },
  });
  vi.spyOn(URL, "createObjectURL").mockImplementation((file) => {
    files.push(file as Blob);
    return "blob:kiem-thu";
  });
  return files;
}

describe("hồ sơ, ảnh và cài đặt", () => {
  it("lưu và đọc lại được qua đúng mã mà trang quản trị dùng", async () => {
    const { config } = await adminApp();
    const { photoId } = await api.uploadPhoto(new Blob([PNG], { type: "image/png" }));
    const profile = { ...sampleProfile, photoId };
    expect(await api.updateProfile(profile)).toEqual(profile);
    expect(await api.getProfile()).toEqual(profile);

    const { id } = await api.createCv(sampleCvVi);
    const saved = await api.updateSettings({ defaultCvId: id, publicBaseUrl: "https://example.com/" });
    expect(saved).toEqual({
      defaultCvId: id,
      publicBaseUrl: "https://example.com",
      browser: { found: true, name: "Chrome giả" },
      dataDir: config.dataDir,
    });
    expect(await api.getSettings()).toEqual(saved);
  });

  it("chỉ ra ô sai của hồ sơ", async () => {
    await adminApp();
    const wrong = { ...sampleProfile, fullName: " ", email: "khong-phai-email" };
    await expect(api.updateProfile(wrong)).rejects.toMatchObject({
      code: "invalid",
      fields: [
        { path: "fullName", message: "Họ tên không được để trống" },
        { path: "email", message: "Email không hợp lệ" },
      ],
    });
  });

  it.each([
    ["PNG", PNG, "image/png"],
    ["JPEG", JPEG, "image/jpeg"],
    ["WebP", WEBP, "image/webp"],
  ])("nhận ảnh %s theo nội dung dù khai sai kiểu, và trả lại đúng kiểu thật", async (_name, bytes, mime) => {
    const { owner } = await adminApp();
    const { photoId } = await api.uploadPhoto(new Blob([bytes], { type: "text/html" }));
    const response = await owner.get(api.photoUrl(photoId));
    expect(response.headers.get("Content-Type")).toBe(mime);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
  });

  it.each([
    ["SVG có mã", SVG],
    ["GIF", GIF],
    ["tệp trống", new Uint8Array()],
    ["trang web", new TextEncoder().encode("<!DOCTYPE html><script>alert(1)</script>")],
  ])("từ chối %s dù khai là ảnh PNG", async (_name, bytes) => {
    await adminApp();
    const upload = api.uploadPhoto(new Blob([bytes as BlobPart], { type: "image/png" }));
    await expect(upload).rejects.toMatchObject({ code: "unsupported_image" });
  });

  it("ảnh không có thì báo không tìm thấy", async () => {
    const { owner } = await adminApp();
    expect(await errorOf(await owner.get(api.photoUrl("khong-co")))).toMatchObject({ status: 404, code: "not_found" });
  });
});

describe("sao lưu và xuất trang tĩnh", () => {
  it("tệp tải về khôi phục được trên máy khác", async () => {
    const first = await adminApp();
    const { photoId } = await api.uploadPhoto(new Blob([PNG]));
    await api.updateProfile({ ...sampleProfile, photoId });
    await api.createCv(sampleCvVi);
    const files = catchDownloads();
    expect(await api.downloadBackup()).toMatch(/^cv-manager-\d{4}-\d{2}-\d{2}\.json$/);
    const backup = JSON.parse(await files[0].text()) as BackupFile;

    const second = await testApp();
    await connectAdmin(second.app, second.store);
    expect(await api.restoreBackup(backup)).toEqual({ cvs: 1, photos: 1 });
    expect(await second.store.getProfile()).toEqual(await first.store.getProfile());
    expect((await api.listCvs()).map((cv) => cv.title)).toEqual([sampleCvVi.title]);
  });

  it("tệp không phải bản sao lưu bị từ chối và không đụng tới dữ liệu", async () => {
    const { owner } = await adminApp();
    const cv = await api.createCv(sampleCvVi);
    for (const body of ["không phải JSON", "null", "[]", "{}", '{"format":"cv-manager-backup"}'])
      expect(await errorOf(await owner.send("/api/admin/backup", { method: "POST", body })), body).toMatchObject({
        status: 422,
        code: "invalid",
      });
    expect(await api.listCvs()).toEqual([cv]);
  });

  it("chưa công khai CV nào thì chưa xuất được", async () => {
    await adminApp();
    await api.createCv({ ...sampleCvVi, status: "draft" });
    await expect(api.downloadSite()).rejects.toMatchObject({ code: "nothing_published" });
  });

  it("tệp zip chỉ có CV công khai và không có thông tin riêng", async () => {
    const { printed } = await adminApp();
    await api.updateProfile(sampleProfile);
    await api.createCv(sampleCvVi);
    await api.createCv({ ...sampleCvEn, status: "draft" });
    const files = catchDownloads();
    expect(await api.downloadSite()).toBe("trang-cv.zip");
    const site = unzipSync(new Uint8Array(await files[0].arrayBuffer()));
    expect(Object.keys(site)).toEqual(expect.arrayContaining(["index.html", `cv/${sampleCvVi.slug}/index.html`]));
    expect(Object.keys(site).some((path) => path.includes(sampleCvEn.slug))).toBe(false);
    const text = Object.values(site).map((bytes) => strFromU8(bytes)).join("\n") + JSON.stringify(printed);
    for (const secret of [sampleProfile.dob, sampleProfile.addressVi, "GHI-CHU-RIENG"]) expect(text).not.toContain(secret);
  });
});
