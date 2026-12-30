import { spawn } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { type CvInput, cvInputSchema, FONTS, TEMPLATES } from "../../src/cv/schema";
import type { Surface } from "../../src/cv/text";
import {
  type BrowserApp,
  type BrowserPool,
  type BrowserSession,
  createBrowserPool,
  findBrowser,
  startBrowser,
} from "../../src/server/browser";
import { createPdfService } from "../../src/server/pdf";
import { sampleCvEn, sampleCvVi, sampleProfile, stressCv } from "../fixtures/sample";
import { readPdf } from "./pdf-reader";

/** In thật bằng Chrome hoặc Edge có trên máy; máy không có thì bỏ qua cả nhóm này. */
describe.skipIf(!findBrowser())("in PDF bằng trình duyệt thật", { timeout: 60_000 }, () => {
  const cacheDir = mkdtempSync(path.join(tmpdir(), "cv-manager-test-pdf-"));
  const sessions: BrowserSession[] = [];
  let prints = 0;
  let killDuringPrint = false;

  const pool = countingPool();
  const service = createPdfService({ cacheDir, pool });

  function countingPool(): BrowserPool {
    const real = createBrowserPool({
      start: (app: BrowserApp) => {
        const session = startBrowser(app);
        sessions.push(session);
        return session;
      },
    });
    return {
      ...real,
      withPage: (app, limit, work) => {
        prints++;
        return real.withPage(app, limit, (page) => {
          if (killDuringPrint) page.browser().process()!.kill("SIGKILL");
          killDuringPrint = false;
          return work(page);
        });
      },
    };
  }

  afterAll(async () => {
    await service.close();
    rmSync(cacheDir, { recursive: true, force: true });
  });

  const print = (cv: CvInput, surface: Surface = "pdf") =>
    service.cvPdf({ profile: sampleProfile, cv, surface, photo: null });
  const browserPid = async () => (await sessions.at(-1)!.ready).process()!.pid!;
  /** Trang in và tiêu đề có thể viết hoa hay xuống dòng tuỳ mẫu, nên so sánh không kể khoảng trắng. */
  const squash = (text: string) => text.replace(/\s+/g, "").toLowerCase();
  let unique = 0;
  /** Mỗi lần gọi ra một nội dung khác để không trúng bộ nhớ đệm. */
  const fresh = (): CvInput => ({
    ...sampleCvEn,
    content: { ...sampleCvEn.content, headline: `Web Developer ${++unique}` },
  });

  it("CV mẫu vừa một trang và có tên tệp để nộp", async () => {
    const { bytes, fileName } = await print(sampleCvVi);
    expect(Buffer.from(bytes.subarray(0, 5)).toString()).toBe("%PDF-");
    expect(fileName).toBe("CV_TranThiMau_LapTrinhVienWeb.pdf");
    expect(readPdf(bytes).pages).toBe(1);
  });

  it("CV dài ra nhiều trang, không mất phần cuối, ký tự HTML in ra như chữ thường", async () => {
    const { pages, runs } = readPdf((await print(stressCv)).bytes);
    expect(pages).toBeGreaterThan(1);
    const text = squash(runs.join(""));
    expect(text).toContain(squash("Vị trí số 9"));
    expect(text).toContain("<script>alert(1)</script>");
  });

  // Hai lỗi này làm hồ sơ trượt khi nhà tuyển dụng tìm theo từ khoá mà nhìn bằng mắt không thấy.
  it.each(FONTS)("phông %s: mỗi kiểu chữ nhúng đúng một phông, từ tiếng Việt không bị tách", async (font) => {
    const vowels = [..."aăâeêioôơuưy"].flatMap((vowel) =>
      ["", "\u0300", "\u0301", "\u0309", "\u0303", "\u0323"].map((tone) => (vowel + tone).normalize("NFC")),
    );
    const syllables = [...vowels, "đ"].flatMap((letter) => [`n${letter}n`, `N${letter.toUpperCase()}N`]).join(" ");
    const words = "phần mềm quản lý sản phẩm nông nghiệp tại tỉnh Vĩnh Long";
    const text = `${words} ${syllables}\n**${words}**\n**${syllables}**`;
    const cv = cvInputSchema.parse({
      ...sampleCvVi,
      content: { headline: words, theme: { font }, sections: [{ id: "t", kind: "text", title: words, text }] },
    });
    const { fonts, runs } = readPdf((await print(cv)).bytes);
    expect(fonts).toHaveLength(3);
    expect(new Set(fonts).size).toBe(3);
    const missing = `${words} ${syllables}`.split(" ").filter((word) => !runs.some((run) => run.includes(word)));
    expect(missing).toEqual([]);
  });

  it.each(TEMPLATES)("mẫu %s: phần mềm lọc hồ sơ đọc được gạch đầu dòng ngay dưới việc của nó", async (template) => {
    const { content } = sampleCvVi;
    const cv = { ...sampleCvVi, content: { ...content, theme: { ...content.theme, template } } };
    const text = squash(readPdf((await print(cv)).bytes).runs.join(""));
    const order = [
      "Trần Thị Mẫu",
      "0900 000 000",
      "Tóm tắt",
      "Kinh nghiệm làm việc",
      "Tham gia 5 dự án",
      "Hệ thống quản lý kho",
      "nhập từ Excel",
      "Phân quyền theo chức năng",
      "Bản đồ số nông sản",
      "Nhân viên IT",
      "Hỗ trợ người dùng",
      "Thi công mạng LAN",
    ].map((phrase) => text.indexOf(squash(phrase)));
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("bản nộp có ngày sinh và địa chỉ, bản công khai thì không; ghi chú riêng không ở bản nào", async () => {
    const [full, web] = await Promise.all([print(sampleCvVi), print(sampleCvVi, "web")]);
    const [fullText, webText] = [full, web].map(({ bytes }) => readPdf(bytes).runs.join(""));
    expect(fullText).toContain("01/01/2000");
    expect(fullText).toContain("Quận Mẫu");
    expect(webText).toContain("0900 000 000");
    expect(webText).not.toContain("01/01/2000");
    expect(webText).not.toContain("Quận Mẫu");
    for (const { bytes } of [full, web]) {
      expect(Buffer.from(bytes).toString("latin1")).not.toContain("GHI-CHU-RIENG");
      expect(readPdf(bytes).runs.join("")).not.toContain("GHI-CHU-RIENG");
    }
  });

  it("đã in rồi thì đọc từ bộ nhớ đệm, không khởi động trình duyệt", async () => {
    const first = await print(sampleCvVi);
    const cold = createPdfService({
      cacheDir,
      pool: createBrowserPool({
        start: () => {
          throw new Error("Không được mở trình duyệt");
        },
      }),
    });
    const again = await cold.cvPdf({ profile: sampleProfile, cv: sampleCvVi, surface: "pdf", photo: null });
    expect(Buffer.compare(Buffer.from(again.bytes), Buffer.from(first.bytes))).toBe(0);
  });

  it("tệp đệm bị cụt thì in lại", async () => {
    const cv = fresh();
    const before = readdirSync(cacheDir);
    const { bytes } = await print(cv);
    const [file] = readdirSync(cacheDir).filter((name) => !before.includes(name));
    writeFileSync(path.join(cacheDir, file), bytes.subarray(0, 1000));
    prints = 0;
    expect(readPdf((await print(cv)).bytes).pages).toBe(1);
    expect(prints).toBe(1);
  });

  it("hai yêu cầu giống nhau cùng lúc chỉ in một lần", async () => {
    const cv = fresh();
    prints = 0;
    const [a, b] = await Promise.all([print(cv), print(cv)]);
    expect(prints).toBe(1);
    expect(a.bytes).toBe(b.bytes);
  });

  it("trình duyệt bị tắt giữa hai lần in, hoặc ngay lúc đang in: vẫn ra PDF", async () => {
    await print(fresh());
    process.kill(await browserPid(), "SIGKILL");
    expect(readPdf((await print(fresh())).bytes).pages).toBe(1);

    killDuringPrint = true;
    const results = await Promise.all([print(fresh()), print(fresh()), print(fresh())]);
    expect(killDuringPrint).toBe(false);
    for (const { bytes } of results) expect(readPdf(bytes).pages).toBe(1);
  });

  it("đóng dịch vụ thì trình duyệt thoát hẳn và hồ sơ tạm được xoá", async () => {
    await print(fresh());
    const pid = await browserPid();
    expect(isAlive(pid)).toBe(true);
    await service.close();
    expect(isAlive(pid)).toBe(false);
    expect(readdirSync(tmpdir()).filter((name) => name.startsWith(`cv-manager-browser-${process.pid}-`))).toEqual([]);
  });

  it("ứng dụng bị tắt ngang (đóng cửa sổ lệnh, End task) không để lại trình duyệt chạy ngầm", async () => {
    const child = spawn(process.execPath, ["--import", "tsx", path.join(import.meta.dirname, "pdf-killed-app.ts")], {
      stdio: ["ignore", "pipe", "inherit"],
    });
    const browser = await new Promise<number>((resolve, reject) => {
      child.stdout.on("data", (data: Buffer) => resolve(Number(data.toString())));
      child.once("exit", (code) => reject(new Error(`Tiến trình con thoát sớm, mã ${code}`)));
    });
    expect(isAlive(browser)).toBe(true);
    child.kill("SIGKILL");
    await expect.poll(() => isAlive(browser), { timeout: 10_000 }).toBe(false);
  });
});

function isAlive(pid: number): boolean {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
}
