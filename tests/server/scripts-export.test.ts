import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { savePdfs, writeSite } from "../../scripts/lib/output";
import { pdfFileName } from "../../src/cv/text";
import type { PdfService } from "../../src/server/types";
import { sampleCvEn, sampleCvVi, sampleProfile } from "../fixtures/sample";
import { tempDir, tempStore } from "./store-setup";

const site = (...paths: string[]) => paths.map((name) => ({ path: name, bytes: Buffer.from(name) }));

describe("ghi trang tĩnh ra thư mục", () => {
  it("lần xuất sau xoá hẳn CV không còn công khai nhưng giữ .git", async () => {
    const dir = path.join(tempDir(), "dist-public");
    await writeSite(site("index.html", "cv/cu/index.html"), dir);
    mkdirSync(path.join(dir, ".git"));
    writeFileSync(path.join(dir, ".git/HEAD"), "ref");
    await writeSite(site("index.html", "cv/moi/index.html"), dir);
    expect(readdirSync(dir).sort()).toEqual([".cv-manager-export", ".git", "cv", "index.html"]);
    expect(readdirSync(path.join(dir, "cv"))).toEqual(["moi"]);
    expect(readFileSync(path.join(dir, ".git/HEAD"), "utf8")).toBe("ref");
  });

  it("từ chối thư mục có tệp của người dùng và không đụng gì tới nó", async () => {
    const dir = tempDir();
    writeFileSync(path.join(dir, "anh-cuoi.txt"), "quý giá");
    await expect(writeSite(site("index.html"), dir)).rejects.toThrow("không ghi đè");
    expect(readdirSync(dir)).toEqual(["anh-cuoi.txt"]);
    expect(readFileSync(path.join(dir, "anh-cuoi.txt"), "utf8")).toBe("quý giá");
  });
});

describe("xuất PDF bản nộp", () => {
  const LONE = "CV_TranThiMau_WebDeveloper.pdf";

  async function setup() {
    const store = await tempStore();
    await store.saveProfile(sampleProfile);
    await store.createCv(sampleCvVi);
    // Chỉ khác chữ hoa: Windows và macOS coi hai tên tệp này là một.
    const shouting = { ...sampleCvVi.content, headline: sampleCvVi.content.headline.toUpperCase() };
    await store.createCv({ ...sampleCvVi, slug: "ban-hai", groupId: null, content: shouting });
    await store.createCv({ ...sampleCvEn, status: "draft" });
    const old = await store.createCv({ ...sampleCvVi, slug: "da-xoa", groupId: null });
    await store.trashCv(old.id);
    const cvPdf = vi.fn<PdfService["cvPdf"]>(async ({ profile, cv }) => ({
      bytes: Buffer.from(`PDF ${cv.slug}`),
      fileName: pdfFileName(profile, cv.content.headline),
    }));
    const pdf: PdfService = { cvPdf, browserInfo: () => ({ found: true, name: "" }), close: async () => {} };
    return { store, pdf, cvPdf, dir: path.join(tempDir(), "Nộp hồ sơ") };
  }

  it("xuất đủ thông tin cho mọi CV, cả bản nháp, trừ thùng rác; trùng tên thì không đè nhau", async () => {
    const { store, pdf, cvPdf, dir } = await setup();
    await savePdfs(store, pdf, dir);
    const contents = readdirSync(dir).map((name) => readFileSync(path.join(dir, name), "utf8"));
    expect(contents.sort()).toEqual(["PDF ban-hai", "PDF lap-trinh-vien-web", "PDF web-developer"]);
    expect(readFileSync(path.join(dir, LONE), "utf8")).toBe("PDF web-developer");
    for (const [input] of cvPdf.mock.calls) expect(input).toMatchObject({ surface: "pdf", profile: { dob: sampleProfile.dob } });
  });

  it.runIf(process.platform === "win32")("tệp đang mở trong trình xem PDF thì bỏ qua, các tệp khác vẫn ghi", async () => {
    const { store, pdf, dir } = await setup();
    await savePdfs(store, pdf, dir);
    const names = readdirSync(dir);
    for (const name of names) writeFileSync(path.join(dir, name), "bản cũ");

    const script = "$f=[IO.File]::Open($env:HELD,'Open','Read','Read'); 'mở'.Length; [void][Console]::In.ReadLine(); $f.Close()";
    const holder = spawn("powershell", ["-NoProfile", "-Command", script], {
      env: { ...process.env, HELD: path.join(dir, LONE) },
      stdio: ["pipe", "pipe", "ignore"],
    });
    const closed = once(holder, "exit");
    onTestFinished(async () => {
      holder.stdin.end("\n");
      await closed;
    });
    await once(holder.stdout, "data");

    const results = await savePdfs(store, pdf, dir);
    expect(results.filter((result) => !result.saved).map((result) => result.fileName)).toEqual([LONE]);
    expect(readdirSync(dir)).toEqual(names);
    for (const name of names)
      expect(readFileSync(path.join(dir, name), "utf8") === "bản cũ", name).toBe(name === LONE);
  }, 20_000);
});
