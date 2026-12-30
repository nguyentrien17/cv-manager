import { describe, expect, it } from "vitest";
import type { CvContent, CvInput, Profile } from "../../src/cv/schema";
import { cvInputSchema, profileSchema, TEMPLATES } from "../../src/cv/schema";
import { sampleCvEn, sampleCvVi, sampleProfile } from "../fixtures/sample";
import { browser, testApp } from "./api-setup";

const PAGE = `/cv/${sampleCvVi.slug}`;

/** Mọi thứ một người lạ nhận được từ CV này: trang, tiêu đề trả lời, và dữ liệu dùng để in PDF công khai. */
async function publicOutput(cvs: CvInput[], profile: Profile) {
  const { app, store, printed } = await testApp();
  await store.saveProfile(profile);
  for (const cv of cvs) await store.createCv(cv);
  const visitor = browser(app);
  const page = await visitor.get(PAGE);
  const html = await page.text();
  const pdfHref = /<a class="web-pdf" href="([^"]+)"/.exec(html)![1];
  const pdf = await visitor.get(pdfHref);
  expect([page.status, pdf.status]).toEqual([200, 200]);
  const everything = [html, JSON.stringify([...page.headers, ...pdf.headers]), JSON.stringify(printed)].join("\n");
  return { html, printed, everything };
}

const VALUES = {
  phone: ["0900 000 000", "0900000000", "+84900000000", "900 000 000"],
  email: ["mau.tran@example.com"],
  address: ["Quận Mẫu", "Sample District"],
  dob: ["01/01/2000"],
} as const;
type Field = keyof typeof VALUES;
const FIELDS = Object.keys(VALUES) as Field[];

const leaked = (text: string) => FIELDS.filter((field) => VALUES[field].some((value) => text.includes(value)));

describe("thông tin riêng không ra khỏi máy", () => {
  it("không đánh dấu gì thì trang hiện đủ, để chắc rằng phép kiểm tra bên dưới có nghĩa", async () => {
    const { everything } = await publicOutput([sampleCvVi], { ...sampleProfile, pdfOnly: [] });
    expect(leaked(everything)).toEqual(FIELDS);
  });

  it.each(FIELDS)("%s chỉ dành cho PDF thì không có trong trang, tiêu đề hay PDF công khai", async (field) => {
    for (const lang of ["vi", "en"] as const) {
      const { everything, printed } = await publicOutput([{ ...sampleCvVi, lang }], { ...sampleProfile, pdfOnly: [field] });
      expect(leaked(everything)).toEqual(FIELDS.filter((other) => other !== field));
      expect(printed[0].surface).toBe("web");
    }
  });

  it.each(FIELDS)("%s bị tắt trong CV thì cũng không lọt ra ngoài", async (field) => {
    const content = { ...sampleCvVi.content, show: { ...sampleCvVi.content.show, [field]: false } };
    const { everything } = await publicOutput([{ ...sampleCvVi, content }], { ...sampleProfile, pdfOnly: [] });
    expect(leaked(everything)).toEqual(FIELDS.filter((other) => other !== field));
  });

  it("tắt mục liên kết thì liên kết cũng không lọt ra ngoài", async () => {
    const content = { ...sampleCvVi.content, show: { ...sampleCvVi.content.show, links: false } };
    const { everything } = await publicOutput([{ ...sampleCvVi, content }], sampleProfile);
    expect(everything).not.toMatch(/github\.com|portfolio/);
  });

  it("ghi chú riêng và tên nội bộ của CV không hiện ở trang, kể cả của bản dịch", async () => {
    const secretVi = { ...sampleCvVi, title: "Nộp công ty A, lương 20 triệu" };
    const secretEn = { ...sampleCvEn, title: "For company B", notes: "GHI-CHU-RIENG của bản tiếng Anh" };
    const { html, everything } = await publicOutput([secretVi, secretEn], sampleProfile);
    expect(everything).not.toContain("GHI-CHU-RIENG");
    expect(html).not.toMatch(/lương 20 triệu|company B/);
    expect(html).toContain("/cv/web-developer");
  });

  it("mục, việc và dự án bị ẩn không nằm trong mã nguồn trang", async () => {
    const cv = structuredClone(sampleCvVi);
    const [summary, , jobs] = cv.content.sections;
    summary.visible = false;
    if (jobs.kind === "entries") {
      jobs.entries[1].visible = false;
      jobs.entries[0].children[0].visible = false;
    }
    const { html } = await publicOutput([cv], sampleProfile);
    expect(html).not.toMatch(/2 năm kinh nghiệm|Công ty TNHH Thử Nghiệm|Hệ thống quản lý kho/);
    expect(html).toContain("Bản đồ số nông sản");
  });
});

/** Hồ sơ và CV có mọi ô chữ đều là `text`, nên ô nào quên xử lý ký tự đặc biệt cũng bị phát hiện. */
function everyFieldIs(text: string, template: CvContent["theme"]["template"]) {
  const block = { visible: true, title: text, subtitle: text, period: text, tech: text, summary: text, bullets: [text] };
  const link = "https://example.com/a";
  const cv = cvInputSchema.parse({
    ...sampleCvVi,
    title: text,
    notes: text,
    content: {
      headline: text,
      theme: { template },
      show: sampleCvVi.content.show,
      sections: [
        { id: text, kind: "text", title: text, text },
        { id: "b", kind: "skills", title: text, area: "side", groups: [{ id: text, name: text, items: text }] },
        {
          id: "c",
          kind: "entries",
          title: text,
          entries: [{ ...block, id: text, link, location: text, children: [{ ...block, id: text, link }] }],
        },
        { id: "d", kind: "list", title: text, items: [text] },
      ],
    },
  });
  const profile = profileSchema.parse({
    ...sampleProfile,
    fullName: text,
    fullNameEn: text,
    phone: text,
    dob: text.slice(0, 20),
    addressVi: text,
    addressEn: text,
    links: [{ id: text, label: text, url: link }],
    pdfOnly: [],
  });
  return { cv, profile };
}

/** Các thẻ có trong trang, kèm tên thuộc tính nhưng bỏ giá trị, ví dụ "a class href". */
const tagsOf = (html: string) =>
  [...html.matchAll(/<([^\s>]+)([^>]*)>/g)].map(([, tag, attributes]) => tag + attributes.replace(/="[^"]*"/g, ""));
const count = (text: string, part: string) => text.split(part).length - 1;

describe("chèn mã qua ô nhập", () => {
  it.each(TEMPLATES)("mẫu %s: mọi ô chữ đều chỉ là chữ", async (template) => {
    const plain = everyFieldIs("chữ thường", template);
    const plainHtml = (await publicOutput([plain.cv], plain.profile)).html;
    const known = new Set(tagsOf(plainHtml));
    const shown = count(plainHtml, "chữ thường");
    expect(shown).toBeGreaterThan(25);

    const attacks = ['"><img src=x onerror=a()>', "'><svg onload=a()>", "</style><script>a()", "</title><script>a()", "<!-- &lt;b&gt;"];
    for (const attack of attacks) {
      const { cv, profile } = everyFieldIs(attack, template);
      const { html } = await publicOutput([cv], profile);
      expect(tagsOf(html).filter((tag) => !known.has(tag)), attack).toEqual([]);
      // Vẫn phải hiện đủ, ở dạng chữ: xoá mất chữ người dùng gõ thì không tính là an toàn.
      expect(count(html, "&lt;"), attack).toBeGreaterThanOrEqual(shown);
    }
  });

  it("tên có ký tự đặc biệt không phá được tiêu đề trả lời của PDF", async () => {
    const { app, store } = await testApp();
    await store.saveProfile({ ...sampleProfile, fullName: 'A"; x="\r\nSet-Cookie: a=b' });
    await store.createCv({ ...sampleCvVi, content: { ...sampleCvVi.content, headline: "Kỹ sư 中文 / \\ .." } });
    const visitor = browser(app);
    const html = await (await visitor.get(PAGE)).text();
    const response = await visitor.get(/<a class="web-pdf" href="([^"]+)"/.exec(html)![1]);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Disposition")).toMatch(/^inline; filename="[\w.]+\.pdf"$/);
    expect(response.headers.get("Set-Cookie")).toBeNull();
  });
});
