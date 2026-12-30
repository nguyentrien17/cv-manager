import path from "node:path";
import { parseArgs } from "node:util";
import { createPdfService } from "../src/server/pdf";
import { savePdfs } from "./lib/output";
import { ROOT, runCommand, withStore } from "./lib/run";

/**
 * Xuất bản nộp (đủ thông tin cá nhân) của mọi CV ra tệp PDF.
 *   --out <thư mục>   nơi ghi, mặc định là dist-pdf
 */
function outputDir(): string {
  try {
    const { values } = parseArgs({ options: { out: { type: "string" } } });
    return path.resolve(values.out || path.join(ROOT, "dist-pdf"));
  } catch {
    throw new Error('Cách dùng: npm run pdf -- --out "D:\\Nộp hồ sơ"\nBỏ --out thì các tệp nằm trong thư mục dist-pdf.');
  }
}

await runCommand(async () => {
  const dir = outputDir();
  await withStore(async (store, { dataDir }) => {
    console.log("Đang in PDF…");
    const pdf = createPdfService({ cacheDir: path.join(dataDir, "cache") });
    const results = await savePdfs(store, pdf, dir).finally(() => pdf.close());

    const saved = results.filter((result) => result.saved);
    if (saved.length > 0) console.log(`Đã xuất ${saved.length} CV vào: ${dir}`);
    for (const { cv, fileName } of saved)
      console.log(`  ${fileName}  (${cv.title}${cv.status === "draft" ? ", bản nháp" : ""})`);

    const held = results.filter((result) => !result.saved).map(({ fileName }) => `  ${fileName}`);
    if (held.length > 0)
      throw new Error(
        `Chưa ghi được các tệp dưới đây vì đang mở ở chương trình khác hoặc được đặt chỉ đọc:\n${held.join("\n")}\n` +
          "Hãy đóng chúng rồi chạy lại.",
      );
  });
});
