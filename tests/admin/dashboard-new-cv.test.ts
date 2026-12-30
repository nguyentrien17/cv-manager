import { describe, expect, it } from "vitest";
import { blankContent, newCvInput, uniqueSlug } from "../../src/admin/pages/dashboard/newCv";
import { printableSections } from "../../src/cv/render/shared";
import { cvInputSchema, type CvRecord, slugSchema } from "../../src/cv/schema";
import { sampleCvVi } from "../fixtures/sample";

describe("uniqueSlug", () => {
  it.each([
    ["Lập trình viên Web", [], "lap-trinh-vien-web"],
    ["Lập trình viên Web", ["lap-trinh-vien-web"], "lap-trinh-vien-web-2"],
    ["Lập trình viên Web", ["lap-trinh-vien-web", "lap-trinh-vien-web-2"], "lap-trinh-vien-web-3"],
    ["IT", [], "cv-it"],
    ["IT", ["cv-it"], "cv-it-2"],
    ["履歴書", [], "cv-moi"],
    ["!!!", ["cv-moi"], "cv-moi-2"],
  ])("%s, đã dùng %j", (title, taken, expected) => {
    expect(uniqueSlug(title, taken)).toBe(expected);
  });

  it("tên dài: thêm số vào cuối mà vẫn trong giới hạn và đúng dạng", () => {
    const title = "Chuyên viên triển khai phần mềm và hỗ trợ kỹ thuật khu vực đồng bằng sông Cửu Long mở rộng";
    const first = uniqueSlug(title, []);
    const taken = [first];
    for (let i = 0; i < 12; i++) taken.push(uniqueSlug(title, taken));
    expect(new Set(taken).size).toBe(13);
    for (const slug of taken) expect(slugSchema.safeParse(slug).success).toBe(true);
  });
});

describe("newCvInput", () => {
  const source: CvRecord = { ...sampleCvVi, id: "gốc", version: 4, createdAt: 1, updatedAt: 2, deletedAt: null };

  it("CV trống qua được kiểm tra của máy chủ và chưa in ra mục nào", () => {
    for (const lang of ["vi", "en"] as const) {
      const input = newCvInput({ title: "  Kế toán  ", lang, source: undefined, takenSlugs: [] });
      expect(cvInputSchema.parse(input)).toEqual(input);
      expect(input.title).toBe("Kế toán");
      expect(input.content.sections.length).toBeGreaterThan(2);
      expect(printableSections(input.content)).toEqual([]);
    }
  });

  it("tên mục theo ngôn ngữ đã chọn", () => {
    const titles = (lang: "vi" | "en") => blankContent(lang).sections.map((section) => section.title);
    expect(titles("vi")).toContain("Học vấn");
    expect(titles("en")).toContain("Education");
  });

  it("chép từ CV đang công khai vẫn ra bản nháp đứng riêng, không mang theo ghi chú", () => {
    const input = newCvInput({ title: "Bản khác", lang: "vi", source, takenSlugs: [source.slug] });
    expect(input).toMatchObject({ status: "draft", groupId: null, notes: "", indexable: false, slug: "ban-khac" });
    expect(input.content).toEqual(source.content);
  });
});
