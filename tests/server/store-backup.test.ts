import { describe, expect, it } from "vitest";
import { photoIdOf } from "../../src/server/photo";
import type { Store } from "../../src/server/types";
import type { BackupFile } from "../../src/shared/api";
import { sampleCvEn, sampleCvVi, sampleProfile, stressCv } from "../fixtures/sample";
import { PNG, SVG } from "./store-photos";
import { rawDatabase, rejection, tempDir, tempStore } from "./store-setup";

/** Dữ liệu có đủ loại: hai bản dịch, một CV trong thùng rác, ảnh, trang chính. */
async function fill(store: Store) {
  const vi = await store.createCv(sampleCvVi);
  await store.createCv(sampleCvEn);
  const trashed = await store.createCv({ ...stressCv, slug: sampleCvVi.slug + "-cu" });
  await store.trashCv(trashed.id);
  const photoId = await store.savePhoto(PNG, "image/png");
  await store.saveProfile({ ...sampleProfile, photoId });
  await store.saveSettings({ defaultCvId: vi.id, publicBaseUrl: "https://example.com" });
  return vi;
}

const contents = async (store: Store) => ({ ...(await store.exportBackup()), exportedAt: "" });
const throughJson = (backup: BackupFile) => JSON.parse(JSON.stringify(backup)) as BackupFile;

describe("sao lưu và khôi phục", () => {
  it("khôi phục sang máy mới cho ra đúng dữ liệu ban đầu", async () => {
    const source = await tempStore();
    await fill(source);
    const backup = throughJson(await source.exportBackup());

    const target = await tempStore();
    await target.createCv({ ...stressCv, slug: "se-bi-thay" });
    expect(await target.restoreBackup(backup)).toEqual({ cvs: 3, photos: 1 });
    expect(await contents(target)).toEqual(await contents(source));
    expect(await target.getCvBySlug("se-bi-thay")).toBeNull();
    expect((await target.getPhoto(photoIdOf(PNG)))?.bytes).toHaveLength(PNG.length);
    // CV vừa khôi phục phải có ít nhất một mốc lịch sử để quay lại.
    for (const cv of await target.listCvs()) expect(await target.listVersions(cv.id)).toHaveLength(1);
  });

  it.each([
    ["version", Number.MAX_SAFE_INTEGER],
    ["updatedAt", 9e15],
  ])("từ chối tệp có %s quá lớn, vì nhận vào thì ứng dụng không mở lại được", async (key, value) => {
    const store = await tempStore();
    await fill(store);
    const backup = throughJson(await store.exportBackup());
    const before = await contents(store);
    Object.assign(backup.cvs[0], { [key]: value });
    await rejection(store.restoreBackup(backup), "invalid");
    expect(await contents(store)).toEqual(before);
  });

  it("thẻ đang mở từ trước khi khôi phục không ghi đè được lên bản vừa khôi phục", async () => {
    const store = await tempStore();
    const { id } = await fill(store);
    const backup = await store.exportBackup();
    await store.updateCv(id, { ...sampleCvVi, title: "Sửa sau khi sao lưu", version: 1 });
    await store.restoreBackup(backup);
    expect((await store.getCv(id))!.title).toBe(sampleCvVi.title);
    for (const version of [1, 2])
      await rejection(store.updateCv(id, { ...sampleCvVi, title: "Từ thẻ cũ", version }), "version_conflict");
  });

  it("không chứa mật khẩu hay phiên đăng nhập, và khôi phục không làm mất chúng", async () => {
    const store = await tempStore();
    await fill(store);
    await store.setPassword("mat-khau-rat-dai");
    const { token } = await store.createSession();
    const backup = await store.exportBackup();
    expect(Object.keys(backup).sort()).toEqual(
      ["cvs", "exportedAt", "format", "formatVersion", "photos", "profile", "settings"].sort(),
    );
    await store.restoreBackup(backup);
    expect(await store.verifyPassword("mat-khau-rat-dai")).toBe(true);
    expect(await store.checkSession(token)).toBe(true);
  });
});

describe("tệp sao lưu hỏng thì dữ liệu hiện có giữ nguyên", () => {
  const cases: [string, (backup: BackupFile) => unknown][] = [
    ["không phải đối tượng", () => null],
    ["không phải tệp sao lưu", (b) => ({ ...b, format: "khac" })],
    ["phiên bản lạ", (b) => ({ ...b, formatVersion: 2 })],
    ["CV cuối cùng có đường dẫn sai", (b) => ({ ...b, cvs: b.cvs.with(-1, { ...b.cvs.at(-1)!, slug: "Có Dấu" }) })],
    ["CV thiếu nội dung", (b) => ({ ...b, cvs: b.cvs.with(-1, { ...b.cvs.at(-1)!, content: undefined as never }) })],
    ["liên kết javascript:", (b) => ({ ...b, profile: { ...b.profile, links: [{ id: "a", label: "", url: "javascript:alert(1)" }] } })],
    ["hai CV cùng mã", (b) => ({ ...b, cvs: [...b.cvs, { ...b.cvs[0], slug: "khac" }] })],
    ["hai CV đang dùng cùng đường dẫn", (b) => ({ ...b, cvs: [...b.cvs, { ...sampleCvVi, id: "moi", version: 1, createdAt: 1, updatedAt: 1, deletedAt: null }] })],
    ["trang chính không có trong tệp", (b) => ({ ...b, settings: { ...b.settings, defaultCvId: "khong-co" } })],
    ["thiếu ảnh của hồ sơ", (b) => ({ ...b, photos: [] })],
    ["ảnh thực ra là SVG", (b) => ({ ...b, profile: { ...b.profile, photoId: photoIdOf(SVG) }, photos: [{ id: photoIdOf(SVG), mime: "image/png", base64: Buffer.from(SVG).toString("base64") }] })],
    ["ảnh bị sửa nội dung", (b) => ({ ...b, photos: [{ ...b.photos[0], base64: Buffer.from([...PNG, 0]).toString("base64") }] })],
  ];

  it.each(cases)("%s", async (_name, damage) => {
    const store = await tempStore();
    await fill(store);
    const before = await contents(store);
    const damaged = damage(throughJson(await store.exportBackup())) as BackupFile;
    const error = await rejection(store.restoreBackup(damaged), "invalid");
    expect(error.message).toContain("dữ liệu hiện có vẫn giữ nguyên");
    expect(await contents(store)).toEqual(before);
  });

  it("CSDL báo lỗi khi đang ghi dở thì huỷ hết, không để lại một nửa", async () => {
    const dir = tempDir();
    const store = await tempStore(dir);
    await fill(store);
    const before = await contents(store);
    const backup = await store.exportBackup();
    await rawDatabase(dir).execute(
      "CREATE TRIGGER dung_giua_chung BEFORE INSERT ON cvs WHEN NEW.lang = 'en' BEGIN SELECT RAISE(ABORT, 'hỏng'); END",
    );
    const error = await store.restoreBackup(backup).catch((reason: Error) => reason);
    expect(String((error as Error).cause)).toContain("hỏng");
    expect(await contents(store)).toEqual(before);
    expect(await store.listVersions(before.cvs[0].id)).not.toHaveLength(0);
  });
});
