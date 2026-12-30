import { describe, expect, it } from "vitest";
import { hasStaticCopy, personalData, shareLink } from "../../src/admin/pages/dashboard/publicLink";
import { addressProblem } from "../../src/admin/pages/settings/publicAddress";
import { sampleCvVi, sampleProfile } from "../fixtures/sample";

const LOCAL = "http://localhost:3100";
const published = { slug: "web", status: "published" } as const;
const draft = { slug: "web", status: "draft" } as const;

describe("shareLink", () => {
  it("đã có địa chỉ công khai: dùng địa chỉ đó và gửi đi được", () => {
    const link = shareLink(published, "https://vi-du.pages.dev", LOCAL);
    expect(link.url).toBe("https://vi-du.pages.dev/cv/web");
    expect(link.problem).toBe("");
  });

  it.each([LOCAL, "http://127.0.0.1:3100", "http://[::1]:3100"])("%s chỉ mở được trên máy này", (origin) => {
    const link = shareLink(published, "", origin);
    expect(link.url).toBe(`${origin}/cv/web`);
    expect(link.problem).toContain("chỉ mở được trên máy của bạn");
    expect(link.needsAddress).toBe(true);
  });

  it.each(["http://192.168.1.20:3100", "http://10.0.0.5", "http://172.20.1.1:3100", "http://may-ban:3100", "http://pc.local"])(
    "%s chỉ mở được trong mạng nội bộ",
    (origin) => {
      expect(shareLink(published, "", origin).problem).toContain("mạng nội bộ");
    },
  );

  it("máy chủ chạy ở tên miền thật thì không cảnh báo gì", () => {
    expect(shareLink(published, "", "https://cv.vi-du.dev").problem).toBe("");
    expect(shareLink(published, "", "http://172.32.0.1").problem).toBe("");
  });

  it("bản nháp luôn được nhắc, dù địa chỉ đã đúng", () => {
    expect(shareLink(draft, "https://vi-du.pages.dev", LOCAL).problem).toContain("bản nháp");
    expect(shareLink(draft, "", LOCAL).advice).toContain("bản nháp");
  });
});

it("hasStaticCopy: trang trên mạng khác với máy chủ đang mở", () => {
  expect(hasStaticCopy("https://vi-du.pages.dev", LOCAL)).toBe(true);
  expect(hasStaticCopy("https://cv.vi-du.dev/", "https://cv.vi-du.dev")).toBe(false);
  expect(hasStaticCopy("", LOCAL)).toBe(false);
});

describe("personalData", () => {
  it("chia đúng phần người lạ thấy và phần chỉ có trong PDF", () => {
    const { shown, hidden } = personalData(sampleProfile, sampleCvVi);
    expect(shown.join()).toContain("0900 000 000");
    expect(shown.join()).not.toContain("Quận Mẫu");
    expect(shown.join()).not.toContain("01/01/2000");
    expect(hidden).toEqual(["địa chỉ", "ngày sinh"]);
  });

  it("ảnh nằm ở đúng phía; mục CV đã tắt thì không nhắc tới", () => {
    const profile = { ...sampleProfile, photoId: "p", pdfOnly: ["photo" as const] };
    const show = { ...sampleCvVi.content.show, phone: false };
    const { shown, hidden } = personalData(profile, { lang: "vi", content: { ...sampleCvVi.content, show } });
    expect(hidden).toEqual(["ảnh"]);
    expect([...shown, ...hidden].join()).not.toContain("điện thoại");
  });
});

describe("addressProblem", () => {
  it.each(["", "https://vi-du.pages.dev", "http://vi-du.dev/cv"])("nhận “%s”", (address) => {
    expect(addressProblem(address)).toBeUndefined();
  });
  it.each(["vi du", "ftp://vi-du.dev", "javascript:alert(1)", "http://localhost:3100", "http://192.168.1.2"])(
    "từ chối “%s”",
    (address) => {
      expect(addressProblem(address)).toBeTypeOf("string");
    },
  );
});
