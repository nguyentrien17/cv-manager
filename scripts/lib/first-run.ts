import { askNewPassword } from "./password-prompt";
import { withStore } from "./run";
import { setUp } from "./seed";

/** Việc cần xong trước khi máy chủ chạy: có dữ liệu ban đầu và có mật khẩu. Lần sau thì không hỏi gì. */
export async function firstRun(): Promise<void> {
  await withStore(async (store) => {
    console.log(await setUp(store));
    if (await store.hasPassword()) return;
    const password = await askNewPassword();
    if (password === null) throw new Error("Chưa đặt mật khẩu nên ứng dụng chưa chạy. Mở lại để đặt mật khẩu.");
    await store.setPassword(password);
    console.log("Đã đặt mật khẩu.");
  });
}
