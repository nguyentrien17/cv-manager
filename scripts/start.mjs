import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * start.bat gọi tệp này: cài gói, dựng trang quản trị, chuẩn bị dữ liệu rồi chạy máy chủ.
 * Viết bằng JavaScript thuần vì lần chạy đầu chưa có tsx, và Node cũ cũng phải đọc được để báo lỗi.
 */
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const inRoot = (name) => path.join(ROOT, name);
const readJson = (name) => JSON.parse(readFileSync(inRoot(name), "utf8"));

const ADMIN_PAGE = "dist/admin/index.html";
const ADMIN_SOURCES = ["src/admin", "src/cv", "src/shared", "vite.config.ts", "package-lock.json"];

function checkNode() {
  const required = readJson("package.json").engines.node.replace(/[^\d.]/g, "");
  const [major, minor] = process.versions.node.split(".").map(Number);
  const [needMajor, needMinor] = required.split(".").map(Number);
  if (major > needMajor || (major === needMajor && minor >= needMinor)) return;
  throw new Error(
    `Máy đang có Node.js ${process.versions.node}, ứng dụng cần bản ${required} trở lên.\n` +
      "Hãy tải bản LTS ở https://nodejs.org, cài xong thì mở lại start.bat.",
  );
}

/** So với danh sách npm ghi lại sau mỗi lần cài xong, nên lần cài dở dang cũng bị phát hiện. */
function needsInstall() {
  const installed = "node_modules/.package-lock.json";
  if (!existsSync(inRoot(installed))) return true;
  const have = readJson(installed).packages;
  return Object.entries(readJson("package-lock.json").packages).some(
    // Gói optional chỉ dành cho hệ điều hành khác thì npm bỏ qua, thiếu là bình thường.
    ([name, wanted]) => name !== "" && !wanted.optional && have[name]?.version !== wanted.version,
  );
}

function needsBuild() {
  if (!existsSync(inRoot(ADMIN_PAGE))) return true;
  const builtAt = statSync(inRoot(ADMIN_PAGE)).mtimeMs;
  // Dùng ctime: tệp chép đè từ bản khác giữ nguyên ngày sửa cũ. Xét cả thư mục để biết có tệp bị xoá.
  const isNewer = (file) => {
    const info = statSync(file);
    return info.ctimeMs > builtAt || (info.isDirectory() && readdirSync(file).some((name) => isNewer(path.join(file, name))));
  };
  return ADMIN_SOURCES.some((name) => isNewer(inRoot(name)));
}

function runStep(message, problem, command, args, options) {
  console.log(message);
  const { status } = spawnSync(command, args, { cwd: ROOT, stdio: "inherit", ...options });
  if (status !== 0) throw new Error(problem);
}

try {
  checkNode();
  // tsx tìm tsconfig.json từ thư mục hiện tại, mà start.bat có thể được gọi từ nơi khác.
  process.chdir(ROOT);
  if (needsInstall())
    runStep(
      "Đang cài các gói cần thiết, lần đầu mất vài phút…",
      "Chưa cài được các gói. Hãy kiểm tra kết nối mạng rồi mở lại start.bat.",
      "npm install --include=dev --no-audit --no-fund",
      [],
      { shell: true },
    );
  if (needsBuild())
    runStep(
      "Đang dựng trang quản trị…",
      "Chưa dựng được trang quản trị. Nguyên nhân nằm ở phần thông báo phía trên.",
      process.execPath,
      // Gọi thẳng tệp của Vite: npm run hỏng khi đường dẫn thư mục có ký tự &.
      [inRoot("node_modules/vite/bin/vite.js"), "build", "--logLevel", "error"],
    );

  const { register } = await import("tsx/esm/api");
  register();
  await (await import("./lib/first-run.ts")).firstRun();
  await import("../src/server/main.ts");
} catch (error) {
  console.error(`\n${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
