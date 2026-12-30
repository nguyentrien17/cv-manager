import { spawnSync } from "node:child_process";
import path from "node:path";
import { PassThrough } from "node:stream";
import { describe, expect, it } from "vitest";
import { askNewPassword } from "../../scripts/lib/password-prompt";
import { tempDir, tempStore } from "./store-setup";

/** Không trùng chữ nào với câu hỏi trên màn hình, để kiểm tra được là nó không bị in ra. */
const PASSWORD = "con mèo tập bơi";
const ENTER = "\r";
const BACKSPACE = "\x7f";
const CTRL_C = "\x03";

/** Cửa sổ lệnh giả: `type` là những gì người dùng gõ, mỗi phần tử là một lần bàn phím gửi tới. */
async function prompt(...type: string[]) {
  const input = Object.assign(new PassThrough(), { isTTY: true, raw: false, setRawMode: (on: boolean) => (input.raw = on) });
  const output = Object.assign(new PassThrough({ encoding: "utf8" }), { isTTY: true });
  const answer = askNewPassword(input, output);
  // Không ở chế độ raw thì chính cửa sổ lệnh sẽ in chữ đang gõ ra màn hình.
  expect(input.raw).toBe(true);
  for (const keys of type) input.write(keys);
  const password = await answer;
  expect(input.raw).toBe(false);
  return { password, screen: String(output.read()) };
}

describe("hỏi mật khẩu mới", () => {
  it("gõ hai lần giống nhau thì nhận, và không hiện chữ nào ra màn hình", async () => {
    const { password, screen } = await prompt(...PASSWORD, ENTER, ...PASSWORD, ENTER);
    expect(password).toBe(PASSWORD);
    for (const word of PASSWORD.split(" ")) expect(screen).not.toContain(word);
    expect(screen).not.toContain("*");
  });

  it("quá ngắn hoặc hai lần khác nhau thì nói rõ lý do và hỏi lại", async () => {
    const { password, screen } = await prompt("ngắn", ENTER, PASSWORD, ENTER, "gõ nhầm mất rồi", ENTER, PASSWORD, ENTER, PASSWORD, ENTER);
    expect(password).toBe(PASSWORD);
    expect(screen).toContain("Mới có 4 ký tự, cần ít nhất 10");
    expect(screen).toContain("không giống nhau");
  });

  it("nhận chữ tiếng Việt từ bộ gõ: bộ gõ tự xoá lùi rồi gõ lại chữ có dấu", async () => {
    const telex = [..."con meo", BACKSPACE, BACKSPACE, ..."èo tap", BACKSPACE, BACKSPACE, ..."ập bơi"];
    expect((await prompt(...telex, ENTER, PASSWORD, ENTER)).password).toBe(PASSWORD);
    // Chữ dựng sẵn và chữ tổ hợp nhìn giống hệt nhau nên phải được coi là một.
    expect((await prompt(PASSWORD.normalize("NFD"), ENTER, PASSWORD, ENTER)).password).toBe(PASSWORD);
  });

  it("dán được, kể cả dán một lúc cả hai dòng", async () => {
    expect((await prompt(`${PASSWORD}\r\n${PASSWORD}\r\n`)).password).toBe(PASSWORD);
  });

  it("phím mũi tên và phím chức năng không lẫn vào mật khẩu", async () => {
    expect((await prompt("\x1b[A", PASSWORD, "\x1b[15~", ENTER, PASSWORD, ENTER)).password).toBe(PASSWORD);
  });

  it("Ctrl+C ở lần hỏi nào cũng huỷ", async () => {
    expect((await prompt("abc", CTRL_C)).password).toBeNull();
    expect((await prompt(PASSWORD, ENTER, "con", CTRL_C)).password).toBeNull();
  });
});

describe("lệnh npm run password", { timeout: 30_000 }, () => {
  const run = (dataDir: string, ...args: string[]) => {
    const { status, stdout, stderr } = spawnSync(process.execPath, ["--import", "tsx", "scripts/set-password.ts", ...args], {
      cwd: path.resolve(import.meta.dirname, "../.."),
      env: { ...process.env, CV_DATA_DIR: dataDir },
      input: `${PASSWORD}\n${PASSWORD}\n`,
      encoding: "utf8",
      timeout: 20_000,
    });
    return { status, output: stdout + stderr };
  };

  it("không có cửa sổ lệnh thì báo rõ rồi thoát, không đứng chờ", async () => {
    const dir = tempDir();
    const { status, output } = run(dir, "--if-missing");
    expect(status).toBe(1);
    expect(output).toContain("npm run password");
    expect(await (await tempStore(dir)).hasPassword()).toBe(false);
  });

  it("từ chối mật khẩu ghi trong lệnh và không in lại nó", async () => {
    const dir = tempDir();
    for (const args of [["--password=bi-mat-khong-in-ra"], ["--if-missing", "bi-mat-khong-in-ra"]]) {
      const { status, output } = run(dir, ...args);
      expect(status).toBe(1);
      expect(output).toContain("lịch sử");
      expect(output).not.toContain("bi-mat-khong-in-ra");
    }
    expect(await (await tempStore(dir)).hasPassword()).toBe(false);
  });

  it("--if-missing im lặng thoát khi đã có mật khẩu, và giữ nguyên mật khẩu đó", async () => {
    const dir = tempDir();
    const store = await tempStore(dir);
    await store.setPassword("mật khẩu đang dùng");
    expect(run(dir, "--if-missing")).toEqual({ status: 0, output: "" });
    expect(await store.verifyPassword("mật khẩu đang dùng")).toBe(true);
  });
});
