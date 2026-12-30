import { mkdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { backupName } from "../src/server/auto-backup";
import { runCommand, withStore } from "./lib/run";

/** Sao lưu toàn bộ dữ liệu ra một tệp JSON; khôi phục trong phần Cài đặt của trang quản trị. */
await runCommand(() =>
  withStore(async (store, { dataDir }) => {
    const backup = await store.exportBackup();
    // Tên có cả giờ để sao lưu nhiều lần trong ngày không ghi đè lên nhau. Bản tự động dùng tên khác
    // và chỉ tự dọn bản của nó, nên tệp ở đây được giữ mãi.
    const now = new Date();
    const time = now.toTimeString().slice(0, 8).replaceAll(":", "");
    const file = path.join(dataDir, "backups", backupName("cv-manager", now).replace(".json", `-${time}.json`));
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(`${file}.tmp`, JSON.stringify(backup));
    await rename(`${file}.tmp`, file);
    console.log(`Đã sao lưu ${backup.cvs.length} CV vào: ${file}`);
  }),
);
