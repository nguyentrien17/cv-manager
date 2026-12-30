import path from "node:path";
import { createPdfService } from "../src/server/pdf";
import { buildSite } from "../src/server/site";
import { writeSite } from "./lib/output";
import { ROOT, runCommand, withStore } from "./lib/run";

/** Xuất các CV đang công khai thành trang tĩnh trong dist-public, sẵn sàng đưa lên mạng. */
const outDir = path.join(ROOT, "dist-public");

await runCommand(() =>
  withStore(async (store, { dataDir }) => {
    console.log("Đang dựng trang và in PDF…");
    const pdf = createPdfService({ cacheDir: path.join(dataDir, "cache") });
    try {
      await writeSite(await buildSite({ store, pdf }), outDir);
    } finally {
      await pdf.close();
    }
    console.log(`Đã xuất trang vào: ${outDir}`);
    console.log("Đưa lên mạng: kéo thả thư mục này vào Cloudflare Pages, hoặc chạy npx wrangler pages deploy dist-public");
    console.log("Tệp README.md có hướng dẫn từng bước.");
  }),
);
