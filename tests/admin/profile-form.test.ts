import { describe, expect, it } from "vitest";
import { changedFields, checkProfile, dropErrors, sameProfile, tidyProfile, toErrors, withScheme } from "../../src/admin/pages/profile/form";
import { profileSchema } from "../../src/cv/schema";
import { sampleProfile } from "../fixtures/sample";

describe("withScheme", () => {
  it.each([
    ["github.com/abc", "https://github.com/abc"],
    ["  www.vi-du.vn  ", "https://www.vi-du.vn"],
    ["vi-du.dev:8080/a", "https://vi-du.dev:8080/a"],
    ["https://github.com/abc", "https://github.com/abc"],
    ["http://vi-du.vn", "http://vi-du.vn"],
    ["", ""],
    ["javascript:alert(1)", "javascript:alert(1)"],
    ["mailto:a@b.com", "mailto:a@b.com"],
    ["github", "github"],
  ])("“%s” → “%s”", (input, expected) => {
    expect(withScheme(input)).toBe(expected);
  });
});

describe("checkProfile", () => {
  it("hồ sơ mẫu lưu được", () => {
    expect(checkProfile(sampleProfile)).toBeNull();
  });

  it("đặt lỗi đúng ô, bằng tiếng Việt", () => {
    const errors = checkProfile({
      ...sampleProfile,
      fullName: "  ",
      email: "sai",
      addressVi: "a".repeat(161),
      links: [
        { id: "1", label: "Tốt", url: "https://vi-du.vn" },
        { id: "2", label: "Hỏng", url: "javascript:alert(1)" },
        { id: "3", label: "Thiếu địa chỉ", url: "" },
      ],
    });
    expect(errors).toEqual({
      fullName: "Họ tên không được để trống",
      email: "Email không hợp lệ",
      addressVi: "Tối đa 160 ký tự",
      "links.1.url": "Liên kết phải bắt đầu bằng http:// hoặc https://",
      "links.2.url": "Thêm địa chỉ, hoặc xoá dòng này",
    });
  });
});

describe("tidyProfile", () => {
  it("cắt khoảng trắng, thêm https, bỏ dòng liên kết trống", () => {
    const tidy = tidyProfile({
      ...sampleProfile,
      phone: " 0900 000 000 ",
      links: [
        { id: "1", label: " GitHub ", url: "github.com/abc" },
        { id: "2", label: " ", url: "" },
      ],
    });
    expect(tidy.phone).toBe("0900 000 000");
    expect(tidy.links).toEqual([{ id: "1", label: "GitHub", url: "https://github.com/abc" }]);
  });

  it("đã sạch thì giữ nguyên, để không tự sinh ra thay đổi chưa lưu", () => {
    expect(sameProfile(tidyProfile(sampleProfile), sampleProfile)).toBe(true);
  });

  it("có xử lý mọi ô chữ của hồ sơ", () => {
    const text = Object.entries(sampleProfile).filter(([, value]) => typeof value === "string");
    const padded = profileSchema.parse({ ...sampleProfile, photoId: null });
    const messy = { ...padded, ...Object.fromEntries(text.map(([key, value]) => [key, `  ${value as string}  `])) };
    expect(sameProfile(tidyProfile(messy), padded)).toBe(true);
  });
});

describe("sameProfile", () => {
  it("bỏ qua thứ tự của pdfOnly nhưng thấy được thay đổi thật", () => {
    expect(sameProfile({ ...sampleProfile, pdfOnly: ["dob", "address"] }, sampleProfile)).toBe(true);
    expect(sameProfile({ ...sampleProfile, pdfOnly: ["dob"] }, sampleProfile)).toBe(false);
    expect(sameProfile({ ...sampleProfile, links: sampleProfile.links.toReversed() }, sampleProfile)).toBe(false);
  });
});

describe("changedFields", () => {
  it("chỉ lấy ô thật sự khác, để không ghi đè ô vừa được sửa ở nơi khác", () => {
    expect(changedFields(sampleProfile, sampleProfile)).toEqual({});
    const pdfOnly = sampleProfile.pdfOnly.toReversed();
    expect(changedFields({ ...sampleProfile, pdfOnly, phone: "0900 111 222", photoId: null }, { ...sampleProfile, photoId: "anh" })).toEqual({
      phone: "0900 111 222",
      photoId: null,
    });
  });
});

it("toErrors giữ lỗi đầu tiên của mỗi ô", () => {
  expect(
    toErrors([
      { path: "email", message: "thứ nhất" },
      { path: "email", message: "thứ hai" },
    ]),
  ).toEqual({ email: "thứ nhất" });
});

it("dropErrors không tạo đối tượng mới khi chẳng có gì để bỏ", () => {
  const errors = { email: "sai" };
  expect(dropErrors(errors, (path) => path === "phone")).toBe(errors);
  expect(dropErrors(errors, (path) => path === "email")).toEqual({});
});
