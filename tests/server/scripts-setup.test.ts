import { writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { setUp } from "../../scripts/lib/seed";
import { EMPTY_PROFILE } from "../../src/cv/schema";
import type { Store } from "../../src/server/types";
import { sampleCvEn, sampleCvVi, sampleProfile } from "../fixtures/sample";
import { PNG } from "./store-photos";
import { tempDir, tempStore } from "./store-setup";

const cvs = [sampleCvVi, sampleCvEn, { ...sampleCvVi, slug: "nhan-vien-it", title: "Nhân viên IT", groupId: null }];

/** Thư mục seed giả, cùng dạng với seed/index.ts thật. */
function seedDir(content: { cvs?: unknown[]; defaultSlug?: string } = {}, photo: Uint8Array | null = PNG): string {
  const dir = tempDir();
  const lines = [
    `export const profile = ${JSON.stringify(sampleProfile)};`,
    `export const cvs = ${JSON.stringify(content.cvs ?? cvs)};`,
    `export const defaultSlug: string = ${JSON.stringify(content.defaultSlug ?? sampleCvEn.slug)};`,
  ];
  writeFileSync(path.join(dir, "index.ts"), lines.join("\n"));
  if (photo) writeFileSync(path.join(dir, "photo.png"), photo);
  return dir;
}

/** Toàn bộ dữ liệu, trừ thời điểm xuất. */
async function everything(store: Store) {
  const backup = await store.exportBackup();
  const versions = await Promise.all(backup.cvs.map((cv) => store.listVersions(cv.id)));
  return { ...backup, exportedAt: "", versions };
}

describe("chuẩn bị dữ liệu lần đầu", () => {
  it("nạp hồ sơ, ảnh, CV đúng thứ tự trong tệp và chọn CV mặc định", async () => {
    const store = await tempStore();
    await setUp(store, seedDir());

    const list = await store.listCvs();
    expect(list.map((cv) => cv.slug)).toEqual(cvs.map((cv) => cv.slug));
    expect(list[0]).toMatchObject(sampleCvVi);
    expect((await store.getSettings()).defaultCvId).toBe(list[1].id);
    const profile = await store.getProfile();
    expect(profile).toEqual({ ...sampleProfile, photoId: expect.any(String) });
    expect(new Uint8Array((await store.getPhoto(profile.photoId!))!.bytes)).toEqual(PNG);
  });

  it("chạy lần nữa không đổi gì, kể cả phần người dùng đã sửa", async () => {
    const store = await tempStore();
    const seed = seedDir();
    await setUp(store, seed);
    const [first] = await store.listCvs();
    await store.updateCv(first.id, { ...first, title: "Đã sửa" });
    await store.saveProfile({ ...(await store.getProfile()), phone: "0911 111 111" });

    const before = await everything(store);
    await setUp(store, seed);
    expect(await everything(store)).toEqual(before);
  });

  it("không nạp lại khi người dùng đã xoá hết CV, hoặc mới chỉ nhập hồ sơ", async () => {
    const store = await tempStore();
    const seed = seedDir();
    await setUp(store, seed);
    for (const cv of await store.listCvs()) await store.deleteCvForever(cv.id);
    await setUp(store, seed);
    expect(await store.listCvs()).toEqual([]);

    const other = await tempStore();
    await other.saveProfile({ ...EMPTY_PROFILE, fullName: "Người Dùng" });
    await setUp(other, seed);
    expect(await other.listCvs()).toEqual([]);
    expect((await other.getProfile()).fullName).toBe("Người Dùng");
  });

  it("CV chỉ còn trong thùng rác cũng là dữ liệu, không nạp đè", async () => {
    const store = await tempStore();
    const cv = await store.createCv(sampleCvVi);
    await store.trashCv(cv.id);
    await setUp(store, seedDir());
    expect((await store.listCvs()).map(({ id }) => id)).toEqual([cv.id]);
  });

  it("thiếu thư mục seed thì vẫn xong, ứng dụng bắt đầu trống", async () => {
    const store = await tempStore();
    expect(await setUp(store, path.join(tempDir(), "khong-co"))).toContain("bắt đầu trống");
    expect(await store.listCvs()).toEqual([]);
    expect(await store.getProfile()).toEqual(EMPTY_PROFILE);
  });

  it("nội dung ban đầu bị sai thì không ghi gì, sửa xong chạy lại là được", async () => {
    const store = await tempStore();
    const same = [sampleCvVi, { ...sampleCvEn, slug: sampleCvVi.slug }];
    await expect(setUp(store, seedDir({ cvs: same, defaultSlug: sampleCvVi.slug }))).rejects.toThrow("cùng đường dẫn");
    await expect(setUp(store, seedDir({ defaultSlug: "khong-ton-tai" }))).rejects.toThrow('"khong-ton-tai"');
    await expect(setUp(store, seedDir({ cvs: [{ title: "Thiếu nhiều thứ" }] }))).rejects.toThrow("chưa hợp lệ");
    await expect(setUp(store, seedDir({}, Buffer.from("không phải ảnh")))).rejects.toThrow("photo.png");
    expect(await store.listCvs()).toEqual([]);

    await setUp(store, seedDir({}, null));
    expect(await store.listCvs()).toHaveLength(cvs.length);
    expect((await store.getProfile()).photoId).toBeNull();
  });

  it("giữ địa chỉ trang web đã nhập trước đó", async () => {
    const store = await tempStore();
    await store.saveSettings({ defaultCvId: null, publicBaseUrl: "https://example.com" });
    await setUp(store, seedDir());
    expect((await store.getSettings()).publicBaseUrl).toBe("https://example.com");
  });
});
