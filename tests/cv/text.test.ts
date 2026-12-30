import { describe, expect, it } from "vitest";
import { accentVars, contrast, MIN_CONTRAST, textOn } from "@/cv/color";
import { publicTranslations } from "@/cv/publish";
import { type CvRecord, profileSchema, safeUrl, slugSchema } from "@/cv/schema";
import {
  internationalPhone,
  parseBold,
  pdfFileName,
  plainText,
  prettyUrl,
  slugify,
  stripDiacritics,
  visibleContacts,
} from "@/cv/text";
import { sampleCvEn, sampleCvVi, sampleProfile } from "../fixtures/sample";

describe("tên và đường dẫn tiếng Việt", () => {
  it("bỏ dấu ở cả hai dạng Unicode (dựng sẵn và tổ hợp)", () => {
    const text = "Đặng Thị Ngọc Huyền ở Đắk Lắk, đường Trưng Nữ Vương";
    const plain = "Dang Thi Ngoc Huyen o Dak Lak, duong Trung Nu Vuong";
    expect(stripDiacritics(text)).toBe(plain);
    expect(stripDiacritics(text.normalize("NFD"))).toBe(plain);
  });

  it.each([
    ["Lập trình viên Web Full-stack", "lap-trinh-vien-web-full-stack"],
    ["  IT Support – Phần cứng & Mạng  ", "it-support-phan-cung-mang"],
    ["C#/.NET", "c-net"],
  ])("tạo đường dẫn từ %s", (input, expected) => {
    expect(slugify(input)).toBe(expected);
    expect(slugSchema.safeParse(expected).success).toBe(true);
  });

  it("cắt đường dẫn dài mà không để gạch nối ở cuối", () => {
    const slug = slugify("chuyên viên ".repeat(20));
    expect(slug.length).toBeLessThanOrEqual(80);
    expect(slugSchema.safeParse(slug).success).toBe(true);
  });

  it("đặt tên tệp PDF chỉ gồm ký tự an toàn", () => {
    expect(pdfFileName(sampleProfile, "IT Support – Phần cứng & Mạng")).toBe("CV_TranThiMau_ITSupportPhanCungMang.pdf");
    expect(pdfFileName(sampleProfile, "")).toBe("CV_TranThiMau.pdf");
    expect(pdfFileName(sampleProfile, '../..\\"<x>'.repeat(30))).toMatch(/^[A-Za-z0-9_]+\.pdf$/);
  });
});

describe("chữ đậm", () => {
  it("tách đúng đoạn đậm và giữ nguyên dấu ** lẻ", () => {
    expect(parseBold("a **b c** d")).toEqual([
      { bold: false, text: "a " },
      { bold: true, text: "b c" },
      { bold: false, text: " d" },
    ]);
    expect(plainText("**a** và ** lẻ")).toBe("a và ** lẻ");
    expect(plainText("****")).toBe("****");
  });
});

describe("liên hệ", () => {
  const show = sampleCvVi.content.show;
  const keys = (surface: "pdf" | "web", profile = sampleProfile) =>
    visibleContacts(profile, { show }, "vi", surface).map((item) => item.key);

  it("bản nộp có đủ thông tin, trang công khai bỏ mục chỉ dành cho PDF", () => {
    expect(keys("pdf")).toEqual(["phone", "email", "link", "link", "address", "dob"]);
    expect(keys("web")).toEqual(["phone", "email", "link", "link"]);
  });

  it("mục đã tắt trong CV thì không hiện ở đâu cả", () => {
    const hidden = { ...show, phone: false, links: false };
    expect(visibleContacts(sampleProfile, { show: hidden }, "vi", "pdf").map((i) => i.key)).toEqual([
      "email",
      "address",
      "dob",
    ]);
  });

  it("bản tiếng Anh dùng địa chỉ tiếng Anh và số điện thoại quốc tế", () => {
    const texts = visibleContacts(sampleProfile, { show }, "en", "pdf").map((i) => i.text);
    expect(texts).toContain("+84 900 000 000");
    expect(texts).toContain("Sample District, Example City");
  });

  it("chỉ đổi số di động Việt Nam sang dạng quốc tế", () => {
    expect(internationalPhone("0901 234 567")).toBe("+84 901 234 567");
    expect(internationalPhone("+1 202 555 0100")).toBe("+1 202 555 0100");
    expect(internationalPhone("1900 1234")).toBe("1900 1234");
  });

  it("rút gọn địa chỉ web để đọc được trên giấy", () => {
    expect(prettyUrl("https://www.github.com/abc/")).toBe("github.com/abc");
  });
});

describe("liên kết an toàn", () => {
  it.each(["javascript:alert(1)", "data:text/html,x", "//evil.example", "https://a b", 'https://a"b', "ftp://x"])(
    "từ chối %s",
    (url) => {
      expect(safeUrl.safeParse(url).success).toBe(false);
    },
  );
  it("hồ sơ không nhận liên kết nguy hiểm", () => {
    const links = [{ id: "x", label: "x", url: "javascript:alert(1)" }];
    expect(profileSchema.safeParse({ ...sampleProfile, links }).success).toBe(false);
  });
});

describe("màu nhấn", () => {
  const colors = ["#0b4fb3", "#ffd400", "#ffffff", "#000000", "#7fd1ae", "#ff0000", "#808080", "#767676", "#111111"];

  it.each(colors)("chữ luôn đủ tương phản với màu %s", (accent) => {
    const vars = accentVars(accent);
    expect(contrast(vars["--accent-ink"], "#ffffff")).toBeGreaterThanOrEqual(MIN_CONTRAST);
    expect(contrast(vars["--accent-ink"], vars["--accent-soft"])).toBeGreaterThanOrEqual(MIN_CONTRAST);
    expect(contrast(textOn(accent), accent)).toBeGreaterThanOrEqual(MIN_CONTRAST);
    expect(contrast(vars["--on-accent-soft"], accent)).toBeGreaterThanOrEqual(MIN_CONTRAST);
  });
});

describe("bản dịch công khai", () => {
  const record = (over: Partial<CvRecord>): CvRecord => ({
    ...sampleCvVi,
    id: "vi",
    version: 1,
    createdAt: 0,
    updatedAt: 0,
    deletedAt: null,
    ...over,
  });
  const vi = record({});
  const en = record({ ...sampleCvEn, id: "en" });

  it("nối hai ngôn ngữ của cùng một CV, tiếng Việt đứng trước", () => {
    expect(publicTranslations([vi, en], en).map((t) => t.cv.id)).toEqual(["vi", "en"]);
  });

  it.each([
    ["bản nháp", { status: "draft" as const }],
    ["trong thùng rác", { deletedAt: 1 }],
    ["vị trí khác", { groupId: "khac" }],
  ])("không dẫn tới CV %s", (_, over) => {
    expect(publicTranslations([vi, { ...en, ...over }], vi).map((t) => t.cv.id)).toEqual(["vi"]);
  });

  it("CV không thuộc nhóm nào thì đứng một mình, kể cả khi có CV khác cũng không có nhóm", () => {
    const a = { ...vi, groupId: null };
    const b = { ...en, groupId: null };
    expect(publicTranslations([a, b], a).map((t) => t.cv.id)).toEqual(["vi"]);
  });
});
