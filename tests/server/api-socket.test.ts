import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { getRequestListener } from "@hono/node-server";
import { expect, it, onTestFinished } from "vitest";
import { errorOf, testApp } from "./api-setup";

// Lỗi này chỉ có trên kết nối thật, app.request() không cho thấy được.
it("đang gửi dở tệp quá lớn thì vẫn nhận được câu báo lỗi, không phải lỗi mất kết nối", async () => {
  const { app, store } = await testApp();
  const { token } = await store.createSession();
  const server = createServer(getRequestListener(app.fetch)).listen(0, "127.0.0.1");
  onTestFinished(() => {
    server.closeAllConnections();
    server.close();
  });
  await once(server, "listening");
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const upload = async (session: string) => {
    const headers = { Origin: origin, Cookie: `cv_session=${session}` };
    const body = new Uint8Array(30 * 1024 * 1024);
    return errorOf(await fetch(`${origin}/api/admin/photo`, { method: "POST", headers, body }));
  };
  expect(await upload(token)).toMatchObject({ status: 413, code: "too_large" });
  expect(await upload("het-han")).toMatchObject({ status: 401, code: "unauthenticated" });
});
