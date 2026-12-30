import { createBrowserPool } from "../../src/server/browser";

/** Đóng vai ứng dụng đang in dở thì bị tắt ngang: báo số hiệu trình duyệt rồi đứng yên chờ bị tắt. */
const pool = createBrowserPool();
const app = pool.find();
if (!app) throw new Error("Máy này không có trình duyệt");
await pool.withPage(app, 60_000, async (page) => {
  process.stdout.write(String(page.browser().process()?.pid));
  await new Promise(() => {});
});
