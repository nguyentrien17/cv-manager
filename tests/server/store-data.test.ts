import { mkdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { EMPTY_PROFILE } from "../../src/cv/schema";
import { photoIdOf } from "../../src/server/photo";
import { openStore } from "../../src/server/store";
import { connect } from "../../src/server/store/connection";
import { cvVersions } from "../../src/server/store/tables";
import { sampleCvVi, sampleProfile } from "../fixtures/sample";
import { JPEG, PNG } from "./store-photos";
import { rawDatabase, rejection, tempDir, tempStore } from "./store-setup";

describe("tệp dữ liệu", () => {
  it("bật WAL và khoá ngoại trên đúng kết nối dùng để ghi", async () => {
    const dir = tempDir();
    const connection = await connect({ dataDir: dir });
    try {
      const orphan = { id: "v", cvId: "khong-co", version: 1, savedAt: 1, title: "", headline: "", input: "{}" };
      const error = await connection.write((tx) => tx.insert(cvVersions).values(orphan)).catch((reason) => reason);
      expect(String(error.cause)).toContain("FOREIGN KEY constraint failed");
      const { rows } = await rawDatabase(dir).execute("PRAGMA journal_mode");
      expect(rows[0].journal_mode).toBe("wal");
    } finally {
      await connection.close();
    }
  });

  it("đọc và ghi dồn dập cùng lúc không lỗi và không mất dữ liệu", async () => {
    const store = await tempStore();
    const jobs = Array.from({ length: 25 }, async (_, n) => {
      const { id } = await store.createCv({ ...sampleCvVi, slug: `cv-so-${n}` });
      await Promise.all([store.listCvs(), store.getProfile(), store.updateCv(id, { ...sampleCvVi, slug: `cv-moi-${n}`, version: 1 })]);
    });
    await Promise.all(jobs);
    const slugs = (await store.listCvs()).map((cv) => cv.slug);
    expect(slugs).toHaveLength(25);
    expect(slugs.every((slug) => slug.startsWith("cv-moi-"))).toBe(true);
  });

  it("một thao tác lỗi không làm kẹt các thao tác sau", async () => {
    const store = await tempStore();
    const failed = store.trashCv("khong-co");
    const next = store.createCv(sampleCvVi);
    await rejection(failed, "not_found");
    expect((await next).version).toBe(1);
  });

  it("mở lại thì dữ liệu còn nguyên, kể cả khi thư mục có dấu cách, dấu tiếng Việt và ký tự lạ", async () => {
    const dir = path.join(tempDir(), "Tài liệu 100% #1", "dữ liệu");
    const first = await openStore({ dataDir: dir });
    const cv = await first.createCv(sampleCvVi);
    await first.close();
    const second = await tempStore(dir);
    expect(await second.listCvs()).toEqual([cv]);
  });

  it("từ chối mở dữ liệu do phiên bản ứng dụng mới hơn tạo ra, và không sửa gì trong đó", async () => {
    const dir = tempDir();
    await (await openStore({ dataDir: dir })).close();
    const raw = rawDatabase(dir);
    await raw.execute("UPDATE meta SET value = '99' WHERE key = 'schema_version'");
    await expect(openStore({ dataDir: dir })).rejects.toThrow("phiên bản ứng dụng mới hơn");
    const { rows } = await raw.execute("SELECT value FROM meta WHERE key = 'schema_version'");
    expect(rows[0].value).toBe("99");
  });

  it("đóng hai lần không lỗi", async () => {
    const store = await openStore({ dataDir: tempDir() });
    await store.close();
    await store.close();
  });
});

describe("hồ sơ và ảnh", () => {
  it("chưa nhập gì thì có hồ sơ trống, nhập rồi thì đọc lại đúng", async () => {
    const store = await tempStore();
    expect(await store.getProfile()).toEqual(EMPTY_PROFILE);
    await store.saveProfile(sampleProfile);
    expect(await store.getProfile()).toEqual(sampleProfile);
  });

  it("giữ nguyên từng byte của ảnh, và cùng một ảnh thì cùng mã", async () => {
    const store = await tempStore();
    // Phần cắt ra từ một vùng nhớ lớn hơn, đúng như dữ liệu đọc từ yêu cầu HTTP.
    const wrapped = new Uint8Array([9, 9, 9, ...PNG, 9]).subarray(3, 3 + PNG.length);
    const id = await store.savePhoto(wrapped, "image/png");
    expect(id).toBe(photoIdOf(PNG));
    expect(await store.savePhoto(PNG, "image/png")).toBe(id);
    const photo = (await store.getPhoto(id))!;
    expect(photo.mime).toBe("image/png");
    expect([...photo.bytes]).toEqual([...PNG]);
    expect(await store.getPhoto("khong-co")).toBeNull();
  });

  it("đổi hoặc bỏ ảnh thì ảnh cũ bị xoá hẳn", async () => {
    const store = await tempStore();
    const old = await store.savePhoto(PNG, "image/png");
    await store.saveProfile({ ...sampleProfile, photoId: old });
    const next = await store.savePhoto(JPEG, "image/jpeg");
    expect(await store.getPhoto(old)).not.toBeNull();
    await store.saveProfile({ ...sampleProfile, photoId: next });
    expect(await store.getPhoto(old)).toBeNull();
    expect(await store.getPhoto(next)).not.toBeNull();
    await store.saveProfile({ ...sampleProfile, photoId: null });
    expect(await store.getPhoto(next)).toBeNull();
  });

  it("không lưu hồ sơ trỏ tới ảnh không có", async () => {
    const store = await tempStore();
    const error = await rejection(store.saveProfile({ ...sampleProfile, photoId: "khong-co" }), "invalid");
    expect(error.fields?.[0].path).toBe("photoId");
    expect(await store.getProfile()).toEqual(EMPTY_PROFILE);
  });
});

describe("cài đặt", () => {
  it("bỏ dấu gạch chéo cuối và phần thừa của địa chỉ công khai", async () => {
    const store = await tempStore();
    expect(await store.getSettings()).toEqual({ defaultCvId: null, publicBaseUrl: "" });
    const saved = await store.saveSettings({ defaultCvId: null, publicBaseUrl: " https://mau.pages.dev/?utm=1 " });
    expect(saved.publicBaseUrl).toBe("https://mau.pages.dev");
    expect(await store.getSettings()).toEqual(saved);
    expect((await store.saveSettings({ defaultCvId: null, publicBaseUrl: "" })).publicBaseUrl).toBe("");
  });

  it.each(["javascript:alert(1)", "data:text/html,x", "ftp://example.com", "example.com"])(
    "từ chối địa chỉ công khai %s",
    async (publicBaseUrl) => {
      const store = await tempStore();
      const error = await rejection(store.saveSettings({ defaultCvId: null, publicBaseUrl }), "invalid");
      expect(error.fields?.[0].path).toBe("publicBaseUrl");
    },
  );

  it("chỉ nhận CV có thật làm trang chính", async () => {
    const store = await tempStore();
    const { id } = await store.createCv(sampleCvVi);
    await store.saveSettings({ defaultCvId: id, publicBaseUrl: "" });
    const error = await rejection(store.saveSettings({ defaultCvId: "khong-co", publicBaseUrl: "" }), "invalid");
    expect(error.fields?.[0].path).toBe("defaultCvId");
    expect((await store.getSettings()).defaultCvId).toBe(id);

    // CV mặc định đang ở thùng rác vẫn phải lưu được các cài đặt khác.
    await store.trashCv(id);
    await store.saveSettings({ defaultCvId: id, publicBaseUrl: "https://example.com" });
    expect((await store.getSettings()).publicBaseUrl).toBe("https://example.com");
  });
});

describe("sao lưu tự động", () => {
  it("mỗi ngày một bản, giữ 14 bản mới nhất, không đụng tệp khác", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const { backupToday } = await import("../../src/server/auto-backup");
      const { readdir, readFile, writeFile } = await import("node:fs/promises");
      const dir = tempDir();
      const store = await tempStore(dir);
      vi.setSystemTime(new Date(2026, 11, 1, 23, 30));
      expect(await backupToday(store, dir)).toBeNull();

      await store.createCv(sampleCvVi);
      mkdirSync(path.join(dir, "backups"), { recursive: true });
      await writeFile(path.join(dir, "backups", "ban-tu-chep.json"), "{}");
      for (let day = 1; day <= 16; day++) {
        vi.setSystemTime(new Date(2026, 11, day, 0, 5));
        expect(await backupToday(store, dir)).toContain(`auto-2026-12-${String(day).padStart(2, "0")}.json`);
        expect(await backupToday(store, dir)).toBeNull();
      }
      const files = (await readdir(path.join(dir, "backups"))).sort();
      expect(files).toHaveLength(15);
      expect(files[0]).toBe("auto-2026-12-03.json");
      expect(files).toContain("ban-tu-chep.json");
      const latest = JSON.parse(await readFile(path.join(dir, "backups", "auto-2026-12-16.json"), "utf8"));
      expect(latest.cvs).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
