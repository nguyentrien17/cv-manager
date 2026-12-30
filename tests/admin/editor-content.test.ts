import { describe, expect, it } from "vitest";
import { longBullets, shortenAdvice } from "../../src/admin/editor/model/advice";
import { describeChanges } from "../../src/admin/editor/model/changes";
import { copyPicked, copySection } from "../../src/admin/editor/model/copy";
import { createSection, entryLabels, insertUnder, newId, SECTION_PRESETS, withTemplate } from "../../src/admin/editor/model/sections";
import type { CvContent, Section } from "../../src/cv/schema";
import { printableSections } from "../../src/cv/render/shared";
import { sampleCvEn, sampleCvVi, stressCv } from "../fixtures/sample";

const content = sampleCvVi.content;
const areas = (value: CvContent) => value.sections.map((section) => section.area);
const allIds = (sections: Section[]) =>
  sections.flatMap((section) => [
    section.id,
    ...(section.kind === "skills" ? section.groups.map((group) => group.id) : []),
    ...(section.kind === "entries" ? section.entries.flatMap((entry) => [entry.id, ...entry.children.map((child) => child.id)]) : []),
  ]);

describe("đổi sang mẫu hai cột", () => {
  const allMain: CvContent = { ...content, sections: content.sections.map((section) => ({ ...section, area: "main" })) };

  it("cột phụ chưa có gì thì chuyển kỹ năng và danh sách sang", () => {
    const next = withTemplate(allMain, "sidebar");
    expect(next.theme.template).toBe("sidebar");
    expect(areas(next)).toEqual(["main", "side", "main", "main", "side"]);
  });

  it("người dùng đã tự chia cột thì giữ nguyên", () => {
    const chosen = { ...allMain, sections: allMain.sections.map((s, i) => (i === 3 ? { ...s, area: "side" as const } : s)) };
    expect(areas(withTemplate(chosen, "sidebar"))).toEqual(["main", "main", "main", "side", "main"]);
  });

  it("mục ở cột phụ đang ẩn hoặc còn trống thì cột phụ vẫn coi là trống", () => {
    const hidden = { ...allMain, sections: allMain.sections.map((s, i) => (i === 3 ? { ...s, area: "side" as const, visible: false } : s)) };
    expect(areas(withTemplate(hidden, "sidebar"))).toEqual(["main", "side", "main", "side", "side"]);
    const blank = { ...allMain, sections: [...allMain.sections, { ...createSection(SECTION_PRESETS[1], "vi") }] };
    expect(printableSections(withTemplate(blank, "sidebar")).some((section) => section.area === "side")).toBe(true);
  });

  it("đổi sang mẫu khác thì không đụng tới cột", () => {
    const next = withTemplate(allMain, "harvard");
    expect(next.theme.template).toBe("harvard");
    expect(next.sections).toBe(allMain.sections);
  });
});

describe("thêm mục mới", () => {
  it("tên mặc định theo ngôn ngữ của CV, có sẵn dòng để gõ, đặt đúng cột", () => {
    for (const preset of SECTION_PRESETS) {
      const section = createSection(preset, "en");
      expect(section.title).toBe(preset.title.en);
      expect(section.area).toBe(preset.kind === "skills" || preset.kind === "list" ? "side" : "main");
      if (section.kind === "entries") expect(section.entries).toHaveLength(1);
      if (section.kind === "skills") expect(section.groups).toHaveLength(1);
    }
  });

  it("nhãn ô nhập đoán theo tên mục, cả hai ngôn ngữ", () => {
    for (const preset of SECTION_PRESETS.filter((item) => item.kind === "entries"))
      expect(entryLabels(preset.title.vi)).toEqual(entryLabels(preset.title.en));
    expect(entryLabels("HỌC VẤN").title).toBe("Tên trường");
    expect(entryLabels("Hoạt động").title).toBe("Tiêu đề");
  });

  it("mã mới không trùng", () => {
    const ids = new Set(Array.from({ length: 2000 }, newId));
    expect(ids.size).toBe(2000);
  });
});

describe("chép từ CV khác", () => {
  it("mọi mã đều mới nhưng nội dung giữ nguyên", () => {
    const copies = content.sections.map(copySection);
    const before = allIds(content.sections);
    const after = allIds(copies);
    expect(new Set([...before, ...after]).size).toBe(before.length * 2);
    expect(copies[1]).toMatchObject({ kind: "skills", title: "Kỹ năng", groups: [{ name: "Frontend" }, {}, {}] });
    expect(copies[2]).toMatchObject({ entries: [{ children: [{ title: "Hệ thống quản lý kho" }, {}] }, {}] });
  });

  it("chọn cả mục thì thêm vào cuối, chọn phần lẻ thì nhập vào mục cùng tên", () => {
    const target = { ...content, sections: [content.sections[2], content.sections[0]] };
    const next = copyPicked(target, content, new Set(["s2", "e2"]));
    expect(next.sections.map((section) => section.title)).toEqual(["Kinh nghiệm làm việc", "Tóm tắt", "Kỹ năng"]);
    expect(next.sections[0]).toMatchObject({ id: "s3", entries: [{ id: "e1" }, { id: "e2" }, { title: "Nhân viên IT" }] });
    expect(new Set(allIds(next.sections)).size).toBe(allIds(next.sections).length);
  });

  it("chưa có mục cùng tên thì tạo mục mới chỉ gồm phần đã chọn", () => {
    const next = copyPicked(sampleCvEn.content, content, new Set(["e2"]));
    expect(next.sections).toHaveLength(3);
    expect(next.sections[2]).toMatchObject({ title: "Kinh nghiệm làm việc", entries: [{ title: "Nhân viên IT" }] });
  });

  it("không chọn gì thì không đổi gì", () => {
    expect(copyPicked(content, sampleCvEn.content, new Set())).toBe(content);
  });
});

describe("đặt lại phần vừa xoá", () => {
  it("về đúng cha dù các mục đã bị đổi chỗ", () => {
    const [summary, skills, jobs] = content.sections;
    if (jobs.kind !== "entries" || skills.kind !== "skills") throw new Error("dữ liệu mẫu đã đổi");
    const removed = jobs.entries[0].children[0];
    const now: CvContent = {
      ...content,
      sections: [{ ...jobs, entries: [jobs.entries[1], { ...jobs.entries[0], children: [jobs.entries[0].children[1]] }] }, summary],
    };
    const next = insertUnder(now, "children", "e1", removed, 0);
    expect(next.sections[0]).toMatchObject({ entries: [{ id: "e2" }, { id: "e1", children: [{ id: "c1" }, { id: "c2" }] }] });
    expect(next.sections[1]).toBe(summary);
    expect(insertUnder(now, "sections", null, skills, 1).sections.map((section) => section.id)).toEqual(["s3", "s2", "s1"]);
  });

  it("cha không còn thì thôi, không chèn nhầm chỗ", () => {
    expect(insertUnder(content, "entries", "khong-co", content.sections[0], 0).sections).toEqual(content.sections);
  });

  it("đã trở lại bằng Ctrl+Z rồi thì không thêm bản thứ hai", () => {
    const [summary, skills, jobs] = content.sections;
    if (jobs.kind !== "entries" || skills.kind !== "skills") throw new Error("dữ liệu mẫu đã đổi");
    expect(insertUnder(content, "sections", null, summary, 0)).toBe(content);
    expect(insertUnder(content, "groups", skills.id, skills.groups[0], 0)).toBe(content);
    expect(insertUnder(content, "entries", jobs.id, jobs.entries[0], 1)).toBe(content);
    expect(insertUnder(content, "children", jobs.entries[0].id, jobs.entries[0].children[0], 0)).toBe(content);
  });
});

describe("so sánh hai bản", () => {
  it("kể đúng chỗ khác, gồm mục thêm, bớt và đổi thứ tự", () => {
    const [summary, skills, jobs, school, strengths] = content.sections;
    const next = {
      ...sampleCvVi,
      notes: "khác",
      content: {
        ...content,
        headline: "Khác",
        theme: { ...content.theme, scale: 0.95 },
        sections: [jobs, { ...summary, title: "Giới thiệu" }, school, strengths, { ...skills, id: "moi", title: "" }],
      },
    };
    expect(describeChanges(sampleCvVi, next)).toEqual([
      "ghi chú riêng",
      "vị trí ứng tuyển",
      "giao diện",
      "mục “Giới thiệu”",
      "thêm mục “chưa đặt tên”",
      "bớt mục “Kỹ năng”",
      "thứ tự các mục",
    ]);
    expect(describeChanges(sampleCvVi, sampleCvVi)).toEqual([]);
  });
});

describe("gợi ý rút gọn", () => {
  it("đo độ dài theo chữ in ra, không tính dấu **", () => {
    const edge = "a".repeat(166);
    expect(longBullets([`**${edge}**`, `${edge}aaaaa`, "ngắn"])).toEqual([1]);
  });

  it("chỉ ra mục chiếm nhiều chỗ nhất kèm việc cần làm", () => {
    const [first] = shortenAdvice(stressCv.content);
    expect(first).toMatchObject({ sectionId: "d", title: "Kinh nghiệm" });
    expect(shortenAdvice({ ...content, sections: [] })).toEqual([]);
  });

  it("bỏ qua mục đang ẩn vì ẩn rồi thì không chiếm chỗ", () => {
    const hidden = { ...stressCv.content, sections: stressCv.content.sections.map((s) => ({ ...s, visible: s.id !== "d" })) };
    expect(shortenAdvice(hidden).map((item) => item.sectionId)).not.toContain("d");
  });
});
