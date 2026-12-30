import { beforeEach, describe, expect, it } from "vitest";
import { dropDraft, readDraft, writeDraft } from "../../src/admin/editor/model/draft";
import { EditorStore, toInput } from "../../src/admin/editor/model/store";
import { checkCv, locate } from "../../src/admin/editor/model/validate";
import type { CvInput, CvRecord } from "../../src/cv/schema";
import { sampleCvVi } from "../fixtures/sample";

const recordOf = (input: CvInput, version = 1): CvRecord => ({
  ...input,
  id: "cv1",
  version,
  createdAt: 1,
  updatedAt: version * 1000,
  deletedAt: null,
});

let store: EditorStore;
beforeEach(() => {
  store = new EditorStore(recordOf(sampleCvVi));
});

describe("trạng thái đã lưu hay chưa", () => {
  it("sửa thì chưa lưu, sửa về như cũ thì coi như đã lưu", () => {
    store.set("content.headline", "Khác", true);
    expect(store.get().dirty).toBe(true);
    store.set("content.headline", sampleCvVi.content.headline, true);
    expect(store.get().dirty).toBe(false);
  });

  it("dòng trống đang gõ dở không tính là thay đổi", () => {
    store.edit("content.sections.4.items", (items: string[]) => [...items, ""], true);
    expect(store.get().dirty).toBe(false);
  });

  it("gõ tiếp trong lúc đang lưu thì phần gõ thêm vẫn là chưa lưu", () => {
    store.set("content.headline", "Bản gửi đi", true);
    const sent = store.input;
    store.set("content.headline", "Bản gửi đi rồi gõ thêm", true);
    store.saved(recordOf(sent, 2));
    expect(store.get().dirty).toBe(true);
    expect(store.input.content.headline).toBe("Bản gửi đi rồi gõ thêm");
    expect(store.get().base.version).toBe(2);
  });

  it("lưu xong gõ tiếp ngay trong ô đó: hoàn tác một lần chỉ bỏ phần gõ sau khi lưu", () => {
    const field = "content.headline";
    store.set(field, "Đã lưu", true);
    store.startSaving();
    const sent = store.input;
    store.set(field, "Đã lưu rồi", true);
    store.saved(recordOf(sent, 2));
    store.set(field, "Đã lưu rồi gõ thêm", true);
    store.undo();
    expect(store.input.content.headline).toBe("Đã lưu");
    expect(store.get().dirty).toBe(false);
    store.undo();
    expect(store.input.content.headline).toBe(sampleCvVi.content.headline);
  });

  it("lưu xong vẫn hoàn tác được, và khi đó lại là chưa lưu", () => {
    store.set("content.headline", "Mới");
    store.saved(recordOf(store.input, 2));
    expect(store.get().dirty).toBe(false);
    store.undo();
    expect(store.input.content.headline).toBe(sampleCvVi.content.headline);
    expect(store.get().dirty).toBe(true);
  });
});

describe("CV bị sửa ở thẻ khác", () => {
  const theirs = recordOf({ ...sampleCvVi, notes: "bản kia" }, 5);

  it("giữ bản của tôi: nội dung không đổi, lần lưu sau dựa trên phiên bản mới nhất", () => {
    store.set("content.headline", "Của tôi");
    store.rebase(theirs);
    expect(store.input.content.headline).toBe("Của tôi");
    expect(store.get()).toMatchObject({ dirty: true, base: { version: 5 } });
  });

  it("mở bản kia: phần đang sửa vẫn lấy lại được bằng hoàn tác", () => {
    store.set("content.headline", "Của tôi");
    store.adopt(theirs);
    expect(store.input.notes).toBe("bản kia");
    expect(store.get().dirty).toBe(false);
    store.undo();
    expect(store.input.content.headline).toBe("Của tôi");
    expect(store.get()).toMatchObject({ dirty: true, base: { version: 5 } });
  });
});

describe("báo lỗi đúng ô", () => {
  const link = "content.sections.2.entries.0.children.1.link";

  it("mở thẻ, mở mục và hết báo đỏ ngay khi sửa xong", () => {
    store.set(link, "github.com/abc");
    const result = checkCv(store.input);
    if (!("problems" in result)) throw new Error("phải có lỗi");
    store.setTab("settings");
    store.reject(result.problems, "client");
    const state = store.get();
    expect(state.tab).toBe("content");
    expect([...state.openCards]).toEqual(["s3", "e1", "c2"]);
    expect(state.target).toEqual({ field: link, focus: true });
    expect(state.errors[link]).toContain("http://");
    store.set(link, "https://github.com/abc", true);
    expect(store.get().errors).toEqual({});
  });

  it("đổi thứ tự mục thì lỗi đi theo ô", () => {
    store.set(link, "x");
    store.reject([{ path: link, message: "" }], "client");
    store.edit("content.sections", (list: unknown[]) => [list[2], list[0], list[1], ...list.slice(3)]);
    expect(Object.keys(store.get().errors)).toEqual(["content.sections.0.entries.0.children.1.link"]);
  });

  it("lỗi địa chỉ trùng do máy chủ báo chỉ hiện khi địa chỉ còn như lúc gửi", () => {
    store.set("slug", "da-co-nguoi-dung");
    store.reject([{ path: "slug", message: "Địa chỉ đã dùng" }], "server");
    expect(store.get()).toMatchObject({ tab: "settings", errors: { slug: "Địa chỉ đã dùng" } });
    store.set("slug", "dia-chi-khac");
    expect(store.get().errors).toEqual({});
  });

  it("lỗi ở một dòng gạch đầu dòng dẫn tới ô chứa cả danh sách và nói rõ dòng nào", () => {
    const bullets = "content.sections.2.entries.1.bullets";
    store.set(bullets, ["ngắn", "a".repeat(601)]);
    const result = checkCv(store.input);
    expect(result).toEqual({ problems: [{ path: `${bullets}.1`, message: "Dòng 2: Dài quá 600 ký tự, hãy rút ngắn lại." }] });
    expect(locate(store.input, `${bullets}.1`)).toEqual({ tab: "content", cards: ["s3", "e2"], field: bullets });
  });

  it("biết mỗi ô nằm ở thẻ nào", () => {
    const place = (path: string) => locate(sampleCvVi, path);
    expect(place("title").tab).toBe("settings");
    expect(place("content.theme.scale").tab).toBe("design");
    expect(place("content.sections.1.area").tab).toBe("design");
    expect(place("content.sections.1.groups.0.items")).toEqual({
      tab: "content",
      cards: ["s2"],
      field: "content.sections.1.groups.0.items",
    });
    expect(place("content.sections")).toMatchObject({ tab: "content", cards: [] });
  });
});

describe("bản nháp trên máy", () => {
  let box: Storage;
  beforeEach(() => {
    const data = new Map<string, string>();
    box = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
      removeItem: (key: string) => void data.delete(key),
    } as Storage;
  });

  it("ghi, đọc lại và xoá theo từng CV", () => {
    writeDraft(box, "cv1", { baseVersion: 3, savedAt: 9, input: sampleCvVi });
    expect(readDraft(box, "cv1")).toEqual({ baseVersion: 3, savedAt: 9, input: sampleCvVi });
    expect(readDraft(box, "cv2")).toBeNull();
    dropDraft(box, "cv1");
    expect(readDraft(box, "cv1")).toBeNull();
  });

  it("lấy lại được cả bản đang gõ dở chưa hợp lệ để lưu", () => {
    const input = { ...sampleCvVi, slug: "a", title: "" };
    writeDraft(box, "cv1", { baseVersion: 1, savedAt: 1, input });
    expect(readDraft(box, "cv1")?.input).toEqual(input);
  });

  it("bỏ qua dữ liệu hỏng hoặc sai cấu trúc", () => {
    for (const bad of ["{", "null", '{"baseVersion":1,"savedAt":1,"input":{"content":{"sections":[{"kind":"lạ"}]}}}']) {
      box.setItem("cv-manager:draft:cv1", bad);
      expect(readDraft(box, "cv1")).toBeNull();
    }
  });

  it("trình duyệt chặn bộ nhớ thì vẫn soạn bình thường", () => {
    const blocked = () => {
      throw new DOMException("chặn", "SecurityError");
    };
    const box = { getItem: blocked, setItem: blocked, removeItem: blocked };
    expect(() => writeDraft(box, "cv1", { baseVersion: 1, savedAt: 1, input: sampleCvVi })).not.toThrow();
    expect(() => dropDraft(box, "cv1")).not.toThrow();
    expect(readDraft(box, "cv1")).toBeNull();
  });
});

it("bản ghi của máy chủ bỏ bớt mã, phiên bản, thời gian khi đưa vào trình soạn", () => {
  expect(toInput(recordOf(sampleCvVi))).toEqual(sampleCvVi);
});
