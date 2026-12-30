import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { tempDir } from "./store-setup";

const ROOT = path.resolve(import.meta.dirname, "../..");
const isWindows = process.platform === "win32";
const HOUR = 3_600_000;

/** Dự án giả: mỗi bước chỉ ghi tên mình vào nhật ký. Đường dẫn cố ý có dấu, khoảng trắng và ký tự &. */
function fakeProject({ engine = ">=22.13", npmWorks = true } = {}) {
  const dir = path.join(tempDir(), "Hồ sơ & CV (thử)");
  const put = (name: string, content: string) => {
    mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    writeFileSync(path.join(dir, name), content);
  };
  const log = (step: string) =>
    `import { appendFileSync } from "node:fs"; appendFileSync(process.env.STEP_LOG, ${step} + "\\n");\n`;
  mkdirSync(path.join(dir, "scripts"), { recursive: true });
  cpSync(path.join(ROOT, "scripts/start.mjs"), path.join(dir, "scripts/start.mjs"));
  cpSync(path.join(ROOT, "start.bat"), path.join(dir, "start.bat"));

  put("package.json", JSON.stringify({ type: "module", engines: { node: engine } }));
  const packages = { "node_modules/a": { version: "1.0.0" }, "node_modules/khac-he": { version: "1.0.0", optional: true } };
  put("package-lock.json", JSON.stringify({ packages: { "": {}, ...packages } }));
  put("node_modules/.package-lock.json", JSON.stringify({ packages: { "node_modules/a": packages["node_modules/a"] } }));
  put("node_modules/vite/bin/vite.js", log('"vite"'));
  put("node_modules/tsx/package.json", JSON.stringify({ name: "tsx", type: "module", exports: { "./esm/api": "./api.js" } }));
  put("node_modules/tsx/api.js", "export const register = () => {};");
  put("scripts/lib/first-run.ts", `${log('"nạp"')}export const firstRun = async () => {};`);
  put("src/server/main.ts", log('["chạy", process.cwd() === process.env.PROJECT, ...process.argv.slice(2)].join(" ")'));
  put("src/admin/main.tsx", "");
  put("src/cv/a.ts", "");
  put("src/shared/a.ts", "");
  put("vite.config.ts", "");
  put("dist/admin/index.html", "");
  const later = new Date(Date.now() + HOUR);
  utimesSync(path.join(dir, "dist/admin/index.html"), later, later);

  put("bin/npm.cmd", `@echo npm>>"%STEP_LOG%"\r\n@exit /b ${npmWorks ? 0 : 1}\r\n`);
  put("bin/npm", `#!/bin/sh\necho npm >> "$STEP_LOG"\nexit ${npmWorks ? 0 : 1}\n`);
  chmodSync(path.join(dir, "bin/npm"), 0o755);

  const run = (command: string, args: string[], extra: object = {}) => {
    const logFile = path.join(dir, "steps.log");
    rmSync(logFile, { force: true });
    const pathKey = Object.keys(process.env).find((key) => key.toUpperCase() === "PATH")!;
    const result = spawnSync(command, args, {
      cwd: tmpdir(),
      encoding: "utf8",
      input: "\r\n",
      env: {
        ...process.env,
        [pathKey]: path.join(dir, "bin") + path.delimiter + process.env[pathKey],
        STEP_LOG: logFile,
        PROJECT: dir,
      },
      ...extra,
    });
    const steps = existsSync(logFile) ? readFileSync(logFile, "utf8").trim().split(/\s*\n/) : [];
    return { steps, code: result.status, stdout: result.stdout, output: result.stdout + result.stderr };
  };
  return {
    dir,
    put,
    start: () => run(process.execPath, [path.join(dir, "scripts/start.mjs"), "--open"]),
    startBat: () =>
      run("cmd.exe", ["/d", "/s", "/c", `""${path.join(dir, "start.bat")}""`], { windowsVerbatimArguments: true }),
  };
}

const RUN = ["nạp", "chạy true --open"];

describe("start.bat và scripts/start.mjs", () => {
  it("đã cài và dựng rồi thì chạy ngay, dù gọi từ thư mục khác", () => {
    expect(fakeProject().start()).toMatchObject({ steps: RUN, code: 0 });
  });

  it("thiếu gói, gói khác bản, hoặc lần cài trước dở dang thì cài lại trước khi làm việc khác", () => {
    const project = fakeProject();
    project.put("node_modules/.package-lock.json", JSON.stringify({ packages: { "node_modules/a": { version: "0.9.0" } } }));
    expect(project.start().steps).toEqual(["npm", ...RUN]);
    rmSync(path.join(project.dir, "node_modules/.package-lock.json"));
    expect(project.start().steps).toEqual(["npm", ...RUN]);
  });

  it("chưa dựng trang quản trị, hoặc mã nguồn mới hơn, thì dựng lại", () => {
    const project = fakeProject();
    const page = path.join(project.dir, "dist/admin/index.html");
    const earlier = new Date(Date.now() - HOUR);
    utimesSync(page, earlier, earlier);
    expect(project.start().steps).toEqual(["vite", ...RUN]);
    rmSync(page);
    expect(project.start().steps).toEqual(["vite", ...RUN]);
  });

  it("Node quá cũ hoặc cài hỏng thì dừng, nói rõ phải làm gì", () => {
    const old = fakeProject({ engine: ">=99.1" }).start();
    expect(old).toMatchObject({ steps: [], code: 1 });
    expect(old.output).toContain("cần bản 99.1 trở lên");

    const offline = fakeProject({ npmWorks: false });
    rmSync(path.join(offline.dir, "node_modules/.package-lock.json"));
    const result = offline.start();
    expect(result).toMatchObject({ steps: ["npm"], code: 1 });
    expect(result.output).toContain("kiểm tra kết nối mạng");
  });

  it("start.bat dùng CRLF, vì cmd đọc sai tệp chỉ có LF", () => {
    expect(readFileSync(path.join(ROOT, "start.bat"), "utf8").replaceAll("\r\n", "")).not.toMatch(/[\r\n]/);
  });

  it.runIf(isWindows)("start.bat chạy được trong đường dẫn khó, và dừng lại chờ khi có lỗi", () => {
    const good = fakeProject().startBat();
    expect(good).toMatchObject({ steps: RUN, code: 0, stdout: "" });
    const bad = fakeProject({ engine: ">=99.1" }).startBat();
    expect(bad.code).toBe(1);
    expect(bad.output).toContain("cần bản 99.1 trở lên");
    // Lỗi đi ra stderr, nên thứ duy nhất ở stdout là câu mời nhấn phím của lệnh pause.
    expect(bad.stdout.trim()).not.toBe("");
  });
});
