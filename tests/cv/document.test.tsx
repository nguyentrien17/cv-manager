import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CvDocument } from "@/cv/render/CvDocument";
import { printableSections, splitItems } from "@/cv/render/shared";
import { type CvContent, cvContentSchema, isTwoColumn, TEMPLATES } from "@/cv/schema";
import type { Surface } from "@/cv/text";
import { sampleCvVi, sampleProfile, stressCv } from "../fixtures/sample";

const profile = { ...sampleProfile, photoId: "anh" };
const render = (content: CvContent, surface: Surface = "pdf") =>
  renderToStaticMarkup(
    <CvDocument profile={profile} content={content} lang="vi" surface={surface} photoUrl="data:image/png;base64,AA" />,
  );
const withTemplate = (template: (typeof TEMPLATES)[number]): CvContent => ({
  ...sampleCvVi.content,
  theme: { ...sampleCvVi.content.theme, template },
});

describe("CvDocument", () => {
  it.each(TEMPLATES)("mẫu %s giữ thứ tự đọc: tên, liên hệ, nội dung chính, rồi cột phụ", (template) => {
    const html = render(withTemplate(template));
    const at = (text: string) => {
      const index = html.indexOf(text);
      expect(index, text).toBeGreaterThan(-1);
      return index;
    };
    expect(at("Trần Thị Mẫu")).toBeLessThan(at("mau.tran@example.com"));
    expect(at("mau.tran@example.com")).toBeLessThan(at("Tóm tắt"));
    expect(at("Tóm tắt")).toBeLessThan(at("Kinh nghiệm làm việc"));
    if (isTwoColumn(template)) expect(at("Kinh nghiệm làm việc")).toBeLessThan(at("Kỹ năng"));
    else expect(at("Kỹ năng")).toBeLessThan(at("Kinh nghiệm làm việc"));
  });

  it("thoát mọi ký tự HTML trong nội dung", () => {
    const html = render(stressCv.content);
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<b>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("bản công khai không chứa địa chỉ và ngày sinh, bản nộp thì có", () => {
    for (const secret of ["01/01/2000", "Quận Mẫu"]) {
      expect(render(sampleCvVi.content, "web")).not.toContain(secret);
      expect(render(sampleCvVi.content, "pdf")).toContain(secret);
    }
  });

  it("mẫu Harvard không in ảnh và không dùng màu nhấn", () => {
    const content = withTemplate("harvard");
    const html = render({ ...content, theme: { ...content.theme, accent: "#ff0000" } });
    expect(html).not.toContain("<img");
    expect(html).not.toContain("#ff0000");
    expect(render(withTemplate("classic"))).toContain("<img");
  });
});

describe("printableSections", () => {
  it("bỏ mục ẩn, mục trống, dự án ẩn và dòng trống", () => {
    const content = cvContentSchema.parse({
      theme: {},
      sections: [
        { id: "1", kind: "text", title: "Ẩn", text: "x", visible: false },
        { id: "2", kind: "text", title: "Trống", text: "  \n " },
        { id: "3", kind: "list", title: "Danh sách trống", items: ["", " "] },
        { id: "4", kind: "skills", title: "Nhóm trống", groups: [{ id: "g", name: "", items: " " }] },
        {
          id: "5",
          kind: "entries",
          title: "Kinh nghiệm",
          entries: [
            { id: "a", title: "Ẩn", visible: false },
            { id: "b", title: "" },
            {
              id: "c",
              title: "Hiện",
              bullets: ["một", "", "  "],
              children: [
                { id: "d", title: "Dự án ẩn", visible: false },
                { id: "e", title: "Dự án hiện" },
              ],
            },
          ],
        },
      ],
    });
    const sections = printableSections(content);
    expect(sections.map((s) => s.id)).toEqual(["5"]);
    const [section] = sections;
    if (section.kind !== "entries") throw new Error("sai loại");
    expect(section.entries.map((e) => e.id)).toEqual(["c"]);
    expect(section.entries[0].bullets).toEqual(["một"]);
    expect(section.entries[0].children.map((c) => c.id)).toEqual(["e"]);
  });
});

describe("splitItems", () => {
  it("không cắt ở dấu phẩy trong ngoặc", () => {
    expect(splitItems("React, Node.js (Express, Hono) , , MySQL")).toEqual(["React", "Node.js (Express, Hono)", "MySQL"]);
    expect(splitItems("a) b, c")).toEqual(["a) b", "c"]);
    expect(splitItems("")).toEqual([]);
  });
});
