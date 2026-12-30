import { describe, expect, it } from "vitest";
import { type CvInput, cvInputSchema, type CvRecord, slugSchema } from "../../src/cv/schema";
import { MAX_VERSIONS_PER_CV } from "../../src/shared/api";
import { sampleCvEn, sampleCvVi } from "../fixtures/sample";
import { rawDatabase, rejection, tempDir, tempStore } from "./store-setup";

const cv = (changes: Partial<CvInput> = {}): CvInput => ({ ...sampleCvVi, groupId: null, ...changes });
const withHeadline = (headline: string): CvInput => cv({ content: { ...sampleCvVi.content, headline } });

describe("tạo và đọc CV", () => {
  it("đọc lại đúng những gì đã lưu", async () => {
    const store = await tempStore();
    const created = await store.createCv(sampleCvVi);
    expect(created).toMatchObject({ ...sampleCvVi, version: 1, deletedAt: null });
    expect(await store.getCv(created.id)).toEqual(created);
    expect(await store.getCvBySlug(sampleCvVi.slug)).toEqual(created);
    expect(await store.getCv("khong-co")).toBeNull();
  });

  it("xếp CV mới sửa lên đầu, kể cả khi các lần lưu sát nhau", async () => {
    const store = await tempStore();
    const a = await store.createCv(cv({ slug: "cv-a" }));
    const b = await store.createCv(cv({ slug: "cv-b" }));
    const c = await store.createCv(cv({ slug: "cv-c" }));
    await store.updateCv(a.id, { ...cv({ slug: "cv-a", title: "Vừa sửa" }), version: 1 });
    expect((await store.listCvs()).map((item) => item.id)).toEqual([a.id, c.id, b.id]);
  });

  it("dữ liệu lưu từ phiên bản cũ, thiếu trường mới, được điền giá trị mặc định", async () => {
    const dir = tempDir();
    const store = await tempStore(dir);
    const { id } = await store.createCv(sampleCvVi);
    await rawDatabase(dir).execute({
      sql: "UPDATE cvs SET content = ? WHERE id = ?",
      args: [JSON.stringify({ headline: "Bản cũ", theme: {} }), id],
    });
    const { content } = (await store.getCv(id))!;
    expect(content).toEqual(cvInputSchema.shape.content.parse({ headline: "Bản cũ", theme: {} }));
    expect(content.show.dob).toBe(false);
  });
});

describe("chống ghi đè khi sửa ở hai nơi", () => {
  it("hai lần lưu cùng lúc từ một bản: chỉ một lần thành công, lần kia được báo", async () => {
    const store = await tempStore();
    const { id } = await store.createCv(sampleCvVi);
    const results = await Promise.allSettled([
      store.updateCv(id, { ...withHeadline("Thẻ thứ nhất"), version: 1 }),
      store.updateCv(id, { ...withHeadline("Thẻ thứ hai"), version: 1 }),
    ]);
    expect(results.map((result) => result.status)).toEqual(["fulfilled", "rejected"]);
    expect(results[1]).toMatchObject({ reason: { code: "version_conflict" } });
    expect(await store.getCv(id)).toMatchObject({ version: 2, content: { headline: "Thẻ thứ nhất" } });
    expect(await store.listVersions(id)).toHaveLength(2);
  });

  it("từ chối lưu đè từ một bản đã cũ", async () => {
    const store = await tempStore();
    const { id } = await store.createCv(sampleCvVi);
    await store.updateCv(id, { ...withHeadline("Lần 2"), version: 1 });
    await store.updateCv(id, { ...withHeadline("Lần 3"), version: 2 });
    await rejection(store.updateCv(id, { ...withHeadline("Từ bản 1"), version: 1 }), "version_conflict");
    await rejection(store.updateCv(id, { ...withHeadline("Từ tương lai"), version: 9 }), "version_conflict");
    expect((await store.getCv(id))!.content.headline).toBe("Lần 3");
  });

  it("lưu mà không đổi gì thì không tạo bản mới", async () => {
    const store = await tempStore();
    const created = await store.createCv(sampleCvVi);
    expect(await store.updateCv(created.id, { ...sampleCvVi, version: 1 })).toEqual(created);
    expect(await store.listVersions(created.id)).toHaveLength(1);
  });

  it("gửi lại một lần lưu đã thành công (mất mạng giữa chừng) không bị coi là sửa chồng", async () => {
    const store = await tempStore();
    const { id } = await store.createCv(sampleCvVi);
    const update = { ...withHeadline("Đã lưu"), version: 1 };
    const saved = await store.updateCv(id, update);
    expect(await store.updateCv(id, update)).toEqual(saved);
  });
});

describe("đường dẫn", () => {
  it("không cho hai CV đang dùng có cùng đường dẫn", async () => {
    const store = await tempStore();
    await store.createCv(cv({ slug: "web-dev" }));
    const other = await store.createCv(cv({ slug: "it-support" }));
    const created = await rejection(store.createCv(cv({ slug: "web-dev" })), "slug_taken");
    expect(created.fields).toEqual([{ path: "slug", message: expect.stringContaining("đã dùng cho CV khác") }]);
    await rejection(store.updateCv(other.id, { ...cv({ slug: "web-dev" }), version: 1 }), "slug_taken");
    expect(await store.listCvs()).toHaveLength(2);
    expect((await store.getCv(other.id))!.slug).toBe("it-support");
  });

  it("bỏ CV vào thùng rác thì đường dẫn dùng lại được; khôi phục thì đổi sang tên còn trống", async () => {
    const store = await tempStore();
    const old = await store.createCv(cv({ slug: "web-dev" }));
    await store.trashCv(old.id);
    expect(await store.getCvBySlug("web-dev")).toBeNull();

    const replacement = await store.createCv(cv({ slug: "web-dev" }));
    await store.createCv(cv({ slug: "web-dev-2" }));
    const restored = await store.restoreCv(old.id);
    expect(restored).toMatchObject({ slug: "web-dev-3", status: "draft", deletedAt: null });
    expect((await store.getCvBySlug("web-dev"))!.id).toBe(replacement.id);
  });

  it("khôi phục khi đường dẫn vẫn trống thì giữ nguyên đường dẫn, nhưng về lại bản nháp", async () => {
    const store = await tempStore();
    const { id } = await store.createCv(sampleCvVi);
    await store.trashCv(id);
    expect(await store.restoreCv(id)).toMatchObject({ slug: sampleCvVi.slug, status: "draft", deletedAt: null });
  });

  it("đường dẫn dài tối đa vẫn hợp lệ sau khi thêm số thứ tự", async () => {
    const store = await tempStore();
    const slug = `${"a".repeat(77)}-bc`;
    const first = await store.createCv(cv({ slug }));
    const copy = await store.duplicateCv(first.id);
    expect(slugSchema.safeParse(copy.slug).success).toBe(true);
    expect(copy.slug).not.toBe(slug);
  });
});

describe("nhân bản và dịch", () => {
  it("nhân bản ra một bản nháp độc lập", async () => {
    const store = await tempStore();
    const original = await store.createCv(sampleCvVi);
    const copy = await store.duplicateCv(original.id);
    expect(copy).toMatchObject({
      title: "Lập trình viên web (bản sao)",
      slug: "lap-trinh-vien-web-2",
      status: "draft",
      groupId: null,
      version: 1,
      content: original.content,
    });
    expect(copy.id).not.toBe(original.id);
    expect(await store.getCv(original.id)).toEqual(original);
  });

  it("tạo bản dịch: cùng nhóm với bản gốc, và bản gốc tăng phiên bản để thẻ đang mở biết", async () => {
    const store = await tempStore();
    const original = await store.createCv(cv());
    const english = await store.duplicateCv(original.id, { translateTo: "en" });
    const after = (await store.getCv(original.id))!;
    expect(english).toMatchObject({
      lang: "en",
      status: "draft",
      title: "Lập trình viên web (English)",
      slug: "lap-trinh-vien-web-en",
    });
    expect(english.groupId).toBeTruthy();
    expect(after).toEqual({ ...original, groupId: english.groupId, version: 2 });

    // Thẻ mở từ trước vẫn giữ groupId rỗng: nếu cho lưu thì hai bản dịch mất liên kết.
    await rejection(store.updateCv(original.id, { ...withHeadline("Từ thẻ cũ"), version: 1 }), "version_conflict");
  });

  it("dùng lại nhóm sẵn có, không đụng tới bản gốc", async () => {
    const store = await tempStore();
    const english = await store.createCv({ ...sampleCvEn, slug: "web-developer-en" });
    const vietnamese = await store.duplicateCv(english.id, { translateTo: "vi" });
    expect(vietnamese).toMatchObject({
      groupId: "web",
      lang: "vi",
      title: "Web developer (Tiếng Việt)",
      slug: "web-developer-vi",
    });
    expect(await store.getCv(english.id)).toEqual(english);
  });

  it("không tạo bản dịch thứ hai cho cùng một ngôn ngữ", async () => {
    const store = await tempStore();
    const original = await store.createCv(cv());
    await rejection(store.duplicateCv(original.id, { translateTo: "vi" }), "invalid");
    const english = await store.duplicateCv(original.id, { translateTo: "en" });
    expect((await rejection(store.duplicateCv(original.id, { translateTo: "en" }), "invalid")).message).toContain(
      english.title,
    );
    await store.trashCv(english.id);
    expect(await store.duplicateCv(original.id, { translateTo: "en" })).toMatchObject({ groupId: english.groupId });
  });

  it("tên dài vẫn nằm trong giới hạn sau khi thêm chú thích", async () => {
    const store = await tempStore();
    const original = await store.createCv(cv({ title: "Đ".repeat(120) }));
    const copy = await store.duplicateCv(original.id);
    expect(copy.title).toHaveLength(120);
    expect(copy.title.endsWith(" (bản sao)")).toBe(true);
    expect(cvInputSchema.safeParse(copy).success).toBe(true);
  });
});

describe("thùng rác", () => {
  it("CV trong thùng rác không sửa và không nhân bản được", async () => {
    const store = await tempStore();
    const { id } = await store.createCv(sampleCvVi);
    const trashed = await store.trashCv(id);
    expect(trashed.deletedAt).toEqual(expect.any(Number));
    const error = await rejection(store.updateCv(id, { ...withHeadline("Mới"), version: 1 }), "not_found");
    expect(error.message).toContain("thùng rác");
    await rejection(store.duplicateCv(id), "not_found");
    expect(await store.listCvs()).toEqual([trashed]);
  });

  it("thẻ mở từ trước khi xoá không ghi đè được lên CV đã khôi phục", async () => {
    const store = await tempStore();
    const { id } = await store.createCv(sampleCvVi);
    await store.trashCv(id);
    await store.restoreCv(id);
    await rejection(store.updateCv(id, { ...withHeadline("Từ thẻ cũ"), version: 1 }), "version_conflict");
    expect((await store.getCv(id))!.status).toBe("draft");
  });

  it("xoá hẳn thì lịch sử và lựa chọn trang chính cũng biến mất", async () => {
    const dir = tempDir();
    const store = await tempStore(dir);
    const kept = await store.createCv(cv({ slug: "giu-lai" }));
    const { id } = await store.createCv(sampleCvVi);
    await store.saveSettings({ defaultCvId: id, publicBaseUrl: "https://example.com" });
    await store.trashCv(id);
    await store.deleteCvForever(id);

    expect(await store.getCv(id)).toBeNull();
    expect(await store.getSettings()).toEqual({ defaultCvId: null, publicBaseUrl: "https://example.com" });
    const { rows } = await rawDatabase(dir).execute("SELECT DISTINCT cv_id FROM cv_versions");
    expect(rows.map((row) => row.cv_id)).toEqual([kept.id]);
  });

  it("báo không tìm thấy khi thao tác trên CV không tồn tại", async () => {
    const store = await tempStore();
    await rejection(store.updateCv("khong-co", { ...sampleCvVi, version: 1 }), "not_found");
    await rejection(store.duplicateCv("khong-co"), "not_found");
    await rejection(store.trashCv("khong-co"), "not_found");
    await rejection(store.restoreCv("khong-co"), "not_found");
    await rejection(store.deleteCvForever("khong-co"), "not_found");
  });
});

describe("lịch sử", () => {
  it("xem lại được nội dung của từng lần lưu", async () => {
    const store = await tempStore();
    const { id } = await store.createCv(sampleCvVi);
    await store.updateCv(id, { ...withHeadline("Lần 2"), title: "Tên mới", version: 1 });
    const [latest, first] = await store.listVersions(id);
    expect(latest).toMatchObject({ version: 2, title: "Tên mới", headline: "Lần 2" });
    expect(first).toMatchObject({ version: 1, title: sampleCvVi.title, headline: sampleCvVi.content.headline });
    expect(await store.getVersion(id, first.id)).toEqual({ ...first, input: sampleCvVi });

    const other = await store.createCv(sampleCvEn);
    expect(await store.getVersion(other.id, first.id)).toBeNull();
  });

  it(`chỉ giữ ${MAX_VERSIONS_PER_CV} lần lưu gần nhất của mỗi CV`, async () => {
    const store = await tempStore();
    const other = await store.createCv(sampleCvEn);
    let record: CvRecord = await store.createCv(sampleCvVi);
    for (let n = 2; n <= MAX_VERSIONS_PER_CV + 3; n++)
      record = await store.updateCv(record.id, { ...withHeadline(`Lần ${n}`), version: record.version });
    const versions = (await store.listVersions(record.id)).map((item) => item.version);
    expect(versions).toHaveLength(MAX_VERSIONS_PER_CV);
    expect([versions[0], versions.at(-1)]).toEqual([MAX_VERSIONS_PER_CV + 3, 4]);
    expect(await store.listVersions(other.id)).toHaveLength(1);
  });
});
