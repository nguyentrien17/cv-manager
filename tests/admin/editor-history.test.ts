import { describe, expect, it } from "vitest";
import { HISTORY_LIMIT, isTyping, record, redo, startHistory, TYPING_PAUSE_MS, undo } from "../../src/admin/editor/model/history";
import { changedPath, getAt, moveItem, updateAt } from "../../src/admin/editor/model/path";
import { sampleCvVi } from "../fixtures/sample";

describe("hoàn tác và làm lại", () => {
  it("gộp các lần gõ liền nhau trong một ô thành một bước", () => {
    let history = startHistory("");
    for (const [index, text] of ["L", "Lậ", "Lập"].entries()) history = record(history, text, "a", 1000 + index * 200);
    expect(history.past).toEqual([""]);
    expect(undo(history).present).toBe("");
    expect(redo(undo(history)).present).toBe("Lập");
  });

  it("tách bước khi đổi ô, khi ngừng gõ lâu và khi thao tác không phải gõ", () => {
    let history = startHistory("0");
    history = record(history, "1", "a", 0);
    history = record(history, "2", "b", 10);
    history = record(history, "3", "b", 10 + TYPING_PAUSE_MS);
    history = record(history, "4", null, 20 + TYPING_PAUSE_MS);
    history = record(history, "5", "b", 30 + TYPING_PAUSE_MS);
    expect(history.past).toEqual(["0", "1", "2", "3", "4"]);
  });

  it("gõ tiếp ngay sau khi hoàn tác là bước mới, không nhập vào bước đã hoàn tác", () => {
    let history = startHistory("");
    history = record(history, "a", "o", 0);
    history = undo(history);
    history = record(history, "b", "o", 10);
    expect(history.past).toEqual([""]);
    expect(history.future).toEqual([]);
    expect(undo(history).present).toBe("");
  });

  it("không tạo bước khi không có gì đổi, và giới hạn số bước", () => {
    const start = startHistory(0);
    expect(record(start, 0)).toBe(start);
    expect(undo(start)).toBe(start);
    expect(redo(start)).toBe(start);
    let history = start;
    for (let value = 1; value <= HISTORY_LIMIT + 5; value++) history = record(history, value);
    expect(history.past).toHaveLength(HISTORY_LIMIT);
    expect(history.past[0]).toBe(5);
  });

  it("dán và cắt là bước riêng, còn bộ gõ tiếng Việt gửi từng chữ qua bộ nhớ tạm vẫn là gõ", () => {
    expect(isTyping("insertText", "a", "ab")).toBe(true);
    expect(isTyping("insertCompositionText", "a", "â")).toBe(true);
    expect(isTyping("deleteContentBackward", "ab", "a")).toBe(true);
    expect(isTyping("insertFromPaste", "a", "a một đoạn dài")).toBe(false);
    expect(isTyping("deleteByCut", "abc", "")).toBe(false);
    expect(isTyping("formatBold", "abc", "**abc**")).toBe(false);
    expect(isTyping("insertFromPaste", "viê", "việ")).toBe(true);
  });
});

describe("sửa theo đường dẫn", () => {
  it("chỉ thay phần được sửa, phần khác giữ nguyên tham chiếu", () => {
    const path = "content.sections.2.entries.0.children.1.title";
    const next = updateAt(sampleCvVi, path, () => "Tên mới");
    expect(getAt(next, path)).toBe("Tên mới");
    expect(getAt(sampleCvVi, path)).toBe("Bản đồ số nông sản");
    expect(next.content.sections[0]).toBe(sampleCvVi.content.sections[0]);
    expect(next.content.sections[2]).not.toBe(sampleCvVi.content.sections[2]);
    expect(next.content.theme).toBe(sampleCvVi.content.theme);
  });

  it("giá trị không đổi thì trả về đúng bản cũ", () => {
    expect(updateAt(sampleCvVi, "content.headline", (value) => value)).toBe(sampleCvVi);
  });

  it("đường dẫn sai thì báo lỗi khi sửa, và đọc ra undefined", () => {
    expect(() => updateAt(sampleCvVi, "content.sections.99.title", () => "x")).toThrow("content.sections.99.title");
    expect(getAt(sampleCvVi, "content.sections.99.title")).toBeUndefined();
  });

  it("đổi chỗ trong danh sách", () => {
    expect(moveItem(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
    expect(moveItem(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
  });

  it("chỉ ra nơi vừa đổi để cuộn tới sau khi hoàn tác", () => {
    const sections = "content.sections";
    const without = updateAt(sampleCvVi, sections, (list: unknown[]) => list.toSpliced(1, 1));
    const moved = updateAt(sampleCvVi, sections, (list: unknown[]) => moveItem(list, 0, 3));
    const typed = updateAt(sampleCvVi, "content.sections.2.entries.1.title", () => "x");
    expect(changedPath(sampleCvVi, sampleCvVi)).toBeNull();
    expect(changedPath(without, sampleCvVi)).toBe("content.sections.1");
    expect(changedPath(sampleCvVi, without)).toBe("content.sections");
    expect(changedPath(moved, sampleCvVi)).toBe("content.sections");
    expect(changedPath(typed, sampleCvVi)).toBe("content.sections.2.entries.1.title");
  });
});
