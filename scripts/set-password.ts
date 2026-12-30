import { askNewPassword } from "./lib/password-prompt";
import { runCommand, withStore } from "./lib/run";

/**
 * Đặt hoặc đổi mật khẩu quản trị, dùng cả khi quên mật khẩu cũ.
 *   --if-missing   đã có mật khẩu thì thôi, không hỏi
 */
const args = process.argv.slice(2);

await runCommand(async () => {
  if (args.some((arg) => arg !== "--if-missing"))
    throw new Error(
      "Không ghi mật khẩu ngay trong lệnh, vì nó sẽ nằm lại trong lịch sử của cửa sổ lệnh.\n" +
        "Hãy chạy npm run password rồi gõ mật khẩu khi được hỏi.",
    );
  await withStore(async (store) => {
    if (args.includes("--if-missing") && (await store.hasPassword())) return;
    const password = await askNewPassword();
    if (password === null) throw new Error("Đã huỷ, mật khẩu không thay đổi.");
    await store.setPassword(password);
    console.log("Đã đặt mật khẩu. Thiết bị nào đang đăng nhập sẽ phải đăng nhập lại.");
  });
});
