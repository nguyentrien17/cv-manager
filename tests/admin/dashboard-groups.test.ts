import { describe, expect, it } from "vitest";
import { filterCvs, groupCvs, keepOrder, missingLang } from "../../src/admin/pages/dashboard/groups";
import type { CvRecord } from "../../src/cv/schema";
import { sampleCvEn, sampleCvVi } from "../fixtures/sample";

function cv(id: string, change: Partial<CvRecord> = {}): CvRecord {
  return { ...sampleCvVi, id, groupId: null, version: 1, createdAt: 0, updatedAt: 0, deletedAt: null, ...change };
}
const ids = (groups: { cvs: CvRecord[] }[]) => groups.map((group) => group.cvs.map((item) => item.id));

describe("groupCvs", () => {
  it("gom bản dịch vào một nhóm, tiếng Việt đứng trước dù sửa sau hay trước", () => {
    const groups = groupCvs([
      cv("en", { lang: "en", groupId: "web", updatedAt: 9 }),
      cv("khác", { updatedAt: 5 }),
      cv("vi", { groupId: "web", updatedAt: 1 }),
    ]);
    expect(ids(groups)).toEqual([["vi", "en"], ["khác"]]);
  });

  it("CV không thuộc nhóm nào thì không bị gom chung với nhau", () => {
    expect(groupCvs([cv("a"), cv("b")])).toHaveLength(2);
  });

  it("nhóm được xếp theo bản sửa gần nhất bên trong", () => {
    const groups = groupCvs([
      cv("cũ", { updatedAt: 3 }),
      cv("vi", { groupId: "web", updatedAt: 1 }),
      cv("en", { lang: "en", groupId: "web", updatedAt: 7 }),
    ]);
    expect(ids(groups)).toEqual([["vi", "en"], ["cũ"]]);
  });

  it("mã nhóm trùng với mã của một CV khác cũng không lẫn vào nhau", () => {
    expect(ids(groupCvs([cv("web"), cv("x", { groupId: "web" })]))).toHaveLength(2);
  });
});

describe("keepOrder", () => {
  it("giữ chỗ cho dòng vừa thay đổi, đưa CV mới lên đầu", () => {
    const opened = ["a", "b", "c"];
    const now = groupCvs([cv("a"), cv("b"), cv("c", { updatedAt: 9 }), cv("mới", { updatedAt: 8 })]);
    expect(ids(keepOrder(now, opened))).toEqual([["mới"], ["a"], ["b"], ["c"]]);
  });

  it("CV vừa có thêm bản dịch (đổi mã nhóm) vẫn ở nguyên chỗ", () => {
    const now = groupCvs([
      cv("a", { updatedAt: 5 }),
      cv("b", { groupId: "g" }),
      cv("b-en", { groupId: "g", lang: "en", updatedAt: 9 }),
    ]);
    expect(ids(keepOrder(now, ["a", "b"]))).toEqual([["a"], ["b", "b-en"]]);
  });
});

it("missingLang chỉ ra ngôn ngữ còn thiếu của nhóm", () => {
  const [single] = groupCvs([cv("vi")]);
  const [english] = groupCvs([cv("en", { lang: "en" })]);
  const [both] = groupCvs([cv("vi", { groupId: "g" }), cv("en", { groupId: "g", lang: "en" })]);
  expect([single, english, both].map(missingLang)).toEqual(["en", "vi", null]);
});

describe("filterCvs", () => {
  const web = cv("web", { title: "Lập trình viên web" });
  const english = cv("en", { ...sampleCvEn, groupId: null, status: "draft" });
  const it_ = cv("it", { title: "Nhân viên IT", slug: "nhan-vien-it", content: { ...sampleCvVi.content, headline: "Hỗ trợ kỹ thuật" } });
  const all = [web, english, it_];

  it.each([
    ["lap trinh", [web]],
    ["LẬP TRÌNH", [web]],
    ["web trinh", [web]],
    ["ky thuat", [it_]],
    ["developer", [english]],
    ["không có", []],
    ["  ", all],
  ])("tìm “%s”", (query, expected) => {
    expect(filterCvs(all, query, "all")).toEqual(expected);
  });

  it("kết hợp chữ tìm với trạng thái", () => {
    expect(filterCvs(all, "", "draft")).toEqual([english]);
    expect(filterCvs(all, "web", "published")).toEqual([web]);
  });
});
