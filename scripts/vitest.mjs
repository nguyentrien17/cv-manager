// Chạy vitest với tên ổ đĩa viết hoa.
// VS Code trên Windows hay mở thư mục dưới dạng "d:\…"; khi đó Node coi "d:\…\vitest" và
// "D:\…\vitest" là hai bản khác nhau và mọi kiểm thử hỏng ngay từ dòng đầu tiên.
import { spawnSync } from "node:child_process";
import path from "node:path";

const cwd = path.resolve(import.meta.dirname, "..").replace(/^[a-z]:/, (drive) => drive.toUpperCase());
const cli = path.join(cwd, "node_modules", "vitest", "vitest.mjs");
const { status } = spawnSync(process.execPath, [cli, ...process.argv.slice(2)], { cwd, stdio: "inherit" });
process.exit(status ?? 1);
