import { runCommand, withStore } from "./lib/run";
import { setUp } from "./lib/seed";

/** Chuẩn bị dữ liệu cho lần chạy đầu. Chạy lại bao nhiêu lần cũng không đổi dữ liệu đang có. */
await runCommand(() => withStore(async (store) => console.log(await setUp(store))));
