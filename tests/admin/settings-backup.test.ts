import { describe, expect, it } from "vitest";
import { describeCvs, readBackup } from "../../src/admin/pages/settings/backupFile";
import { checkPasswords } from "../../src/admin/pages/settings/passwords";
import type { CvRecord } from "../../src/cv/schema";
import type { BackupFile } from "../../src/shared/api";
import { sampleCvEn, sampleCvVi, sampleProfile } from "../fixtures/sample";

const record = (id: string, change: Partial<CvRecord>): CvRecord => ({
  ...sampleCvVi,
  id,
  version: 1,
  createdAt: 1,
  updatedAt: 2,
  deletedAt: null,
  ...change,
});

const backup: BackupFile = {
  format: "cv-manager-backup",
  formatVersion: 1,
  exportedAt: "2026-03-12T08:00:00.000Z",
  profile: sampleProfile,
  settings: { defaultCvId: "a", publicBaseUrl: "" },
  cvs: [record("a", {}), record("b", { ...sampleCvEn, status: "draft" }), record("c", { slug: "da-bo", deletedAt: 5 })],
  photos: [],
};

function problemOf(change: object): string {
  const result = readBackup(JSON.stringify({ ...backup, ...change }));
  return result.ok ? "" : result.problem;
}

describe("readBackup", () => {
  it("đọc lại đúng tệp do ứng dụng xuất ra", () => {
    expect(readBackup(JSON.stringify(backup))).toEqual({ ok: true, backup });
  });

  it.each(["", "không phải json", '{"format":"cv-manager-backup",', "[]", "null", '{"format":"khác","formatVersion":1}'])(
    "từ chối tệp lạ: %s",
    (text) => {
      const result = readBackup(text);
      expect(result.ok).toBe(false);
      expect(!result.ok && result.problem).toContain("không phải tệp sao lưu");
    },
  );

  it("phân biệt tệp của phiên bản mới hơn với tệp hỏng", () => {
    expect(problemOf({ formatVersion: 2, cvs: "cấu trúc mới" })).toContain("phiên bản mới hơn");
  });

  it("chỉ ra chỗ hỏng khi một CV trong tệp bị sửa tay", () => {
    const broken = [backup.cvs[0], { ...backup.cvs[1], slug: "Có Dấu" }];
    expect(problemOf({ cvs: broken })).toContain("cvs.1.slug");
    expect(problemOf({ profile: undefined })).toContain("profile");
    expect(problemOf({ photos: [{ id: 1 }] })).toContain("photos.0");
  });
});

it("describeCvs đếm CV trong thùng rác riêng", () => {
  expect(describeCvs(backup.cvs)).toBe("1 công khai, 1 bản nháp, 1 trong thùng rác");
  expect(describeCvs([backup.cvs[1]])).toBe("1 bản nháp");
  expect(describeCvs([])).toBe("không có CV nào");
});

describe("checkPasswords", () => {
  const good = { current: "mat-khau-cu-1", next: "mat-khau-moi-2", repeat: "mat-khau-moi-2" };
  it("đủ điều kiện thì không có lỗi", () => {
    expect(checkPasswords(good)).toEqual({});
  });
  it.each([
    ["current", { ...good, current: "" }],
    ["next", { ...good, next: "ngan", repeat: "ngan" }],
    ["next", { ...good, next: good.current, repeat: good.current }],
    ["repeat", { ...good, repeat: "mat-khau-moi-3" }],
  ])("báo lỗi ở ô %s", (field, values) => {
    expect(Object.keys(checkPasswords(values))).toEqual([field]);
  });
});
