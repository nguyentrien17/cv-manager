import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { MIN_PASSWORD_LENGTH } from "../../src/shared/api";

type Input = NodeJS.ReadableStream & { isTTY?: boolean };
type Output = NodeJS.WritableStream & { isTTY?: boolean };

/** Hỏi mật khẩu mới hai lần, chữ gõ vào không hiện ra. Trả về null nếu người dùng nhấn Ctrl+C. */
export async function askNewPassword(input: Input = process.stdin, output: Output = process.stdout) {
  if (!input.isTTY || !output.isTTY)
    throw new Error(
      "Cần gõ mật khẩu trực tiếp trong cửa sổ lệnh. Hãy mở PowerShell hoặc Command Prompt (không dùng Git Bash) " +
        "ở thư mục ứng dụng rồi chạy: npm run password",
    );

  // readline lo việc dán, xoá lùi và phím mũi tên. Nó in chữ ra một nơi không ai thấy.
  const nowhere = new Writable({ write: (_chunk, _encoding, done) => done() });
  const reader = createInterface({ input, output: nowhere, terminal: true, historySize: 0 });
  reader.on("SIGINT", () => reader.close());
  const lines = reader[Symbol.asyncIterator]();

  async function ask(question: string): Promise<string | null> {
    output.write(question);
    const line = await lines.next();
    output.write("\n");
    // Bộ gõ khác nhau có thể tạo cùng một chữ bằng chuỗi ký tự khác nhau.
    return line.done ? null : line.value.normalize("NFKC");
  }

  try {
    output.write(`\nĐặt mật khẩu cho trang quản trị, ít nhất ${MIN_PASSWORD_LENGTH} ký tự.\n`);
    output.write("Chữ gõ vào sẽ không hiện ra. Gõ xong nhấn Enter.\n");
    for (;;) {
      const first = await ask("Mật khẩu mới: ");
      if (first === null) return null;
      if (first.length < MIN_PASSWORD_LENGTH) {
        output.write(`Mới có ${first.length} ký tự, cần ít nhất ${MIN_PASSWORD_LENGTH}. Hãy gõ lại.\n`);
        continue;
      }
      const second = await ask("Gõ lại lần nữa: ");
      if (second === null) return null;
      if (second === first) return first;
      output.write("Hai lần gõ không giống nhau. Hãy gõ lại từ đầu.\n");
    }
  } finally {
    reader.close();
  }
}
