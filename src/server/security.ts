import type { Context, MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { getCookie, setCookie } from "hono/cookie";
import { MAX_PHOTO_BYTES } from "../shared/api";
import type { Config } from "./config";
import { AppError } from "./errors";
import type { AppEnv, Deps } from "./http";
import type { Store } from "./types";

type Middleware = MiddlewareHandler<AppEnv>;

/** Trang công khai không có mã JavaScript nào, nên cấm hẳn: chèn được thẻ script cũng không chạy. */
export const PUBLIC_CSP =
  "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; font-src 'self'; " +
  "base-uri 'none'; form-action 'none'; frame-ancestors 'self'";
export const ADMIN_CSP =
  "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; " +
  "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";
/** Bản A4 để tự in nhúng sẵn ảnh và phông, không gọi ra ngoài. */
export const A4_CSP =
  "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; " +
  "base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

export const securityHeaders: Middleware = async (c, next) => {
  await next();
  const { headers } = c.res;
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "same-origin");
  headers.set("Cross-Origin-Resource-Policy", "same-origin");
  // Không gắn CSP cho PDF vì trình xem PDF của Chrome sẽ bị chặn theo.
  const type = headers.get("Content-Type") ?? "";
  if (/html|svg/.test(type) && !headers.has("Content-Security-Policy")) headers.set("Content-Security-Policy", PUBLIC_CSP);
};

const LOOPBACK = /^(localhost|127(\.\d+){3}|\[?::1\]?)$/;

/**
 * Khi ứng dụng chỉ mở cho máy này thì cũng chỉ nhận tên của máy này. Nếu không, một trang web lạ có thể
 * trỏ tên miền của nó về 127.0.0.1 rồi đọc CV và dò mật khẩu ngay trong trình duyệt của chủ máy.
 */
export function localNamesOnly({ host, port, trustProxy }: Config): Middleware {
  const reachableByOthers = trustProxy || !LOOPBACK.test(host);
  return async (c, next) => {
    if (reachableByOthers || LOOPBACK.test(new URL(c.req.url).hostname)) return next();
    return c.text(
      `Ứng dụng đang chỉ phục vụ máy này. Hãy mở http://localhost:${port}/admin\n` +
        "Nếu bạn đưa ứng dụng ra ngoài qua proxy, hãy khởi động lại nó với TRUST_PROXY=1.",
      403,
    );
  };
}

export const noStore: Middleware = async (c, next) => {
  await next();
  c.res.headers.set("Cache-Control", "no-store");
};

const forwarded = (c: Context<AppEnv>, name: string) => c.req.header(name)?.split(",").at(-1)?.trim();

function isHttps(c: Context<AppEnv>, config: Config): boolean {
  if (config.trustProxy && forwarded(c, "x-forwarded-proto") === "https") return true;
  return new URL(c.req.url).protocol === "https:";
}

/** Địa chỉ người gửi, dùng để đếm số lần nhập sai mật khẩu. */
export function clientAddress(c: Context<AppEnv>, config: Config): string {
  // Proxy ghi thêm địa chỉ thật vào cuối; phần đầu do người gửi tự khai nên không tin được.
  const fromProxy = config.trustProxy ? forwarded(c, "x-forwarded-for") : undefined;
  return fromProxy || c.env?.incoming?.socket.remoteAddress || "unknown";
}

/**
 * Yêu cầu làm thay đổi dữ liệu phải đến từ chính trang này. SameSite=Strict chưa đủ: trình duyệt
 * coi mọi cổng của localhost là cùng một site, kể cả ứng dụng khác đang chạy trên máy.
 */
export function sameOriginWrites(config: Config): Middleware {
  return async (c, next) => {
    if (!["GET", "HEAD", "OPTIONS"].includes(c.req.method) && c.req.header("sec-fetch-site") !== "same-origin") {
      const own = `${isHttps(c, config) ? "https" : "http"}://${new URL(c.req.url).host}`;
      if (c.req.header("origin") !== own)
        throw new AppError("forbidden_origin", "Yêu cầu đến từ trang khác nên bị từ chối. Hãy mở lại trang quản trị.");
    }
    await next();
  };
}

const MB = 1024 * 1024;
const JSON_LIMIT = { bytes: MB, message: "Nội dung vượt quá 1 MB nên không lưu được. Hãy rút gọn bớt." };
const LARGER_LIMITS: Record<string, typeof JSON_LIMIT> = {
  "/api/admin/photo": { bytes: MAX_PHOTO_BYTES, message: "Ảnh lớn hơn 5 MB. Hãy chọn ảnh nhỏ hơn." },
  "/api/admin/backup": { bytes: 40 * MB, message: "Tệp sao lưu lớn hơn 40 MB nên không nhận được." },
};

export const limitBody: Middleware = (c, next) => {
  const { bytes, message } = LARGER_LIMITS[c.req.path] ?? JSON_LIMIT;
  const onError = () => {
    throw new AppError("too_large", message);
  };
  // Phải từ chối trước khi bodyLimit chạm vào thân yêu cầu. Chạm rồi mới từ chối thì phần chưa đọc làm
  // kết nối bị cắt giữa chừng, và trình duyệt chỉ báo mất mạng thay vì câu ở trên.
  if (Number(c.req.header("content-length")) > bytes) onError();
  return bodyLimit({ maxSize: bytes, onError })(c, next);
};

const SESSION_COOKIE = "cv_session";

export async function hasSession(c: Context<AppEnv>, store: Store): Promise<boolean> {
  const token = getCookie(c, SESSION_COOKIE);
  return token ? store.checkSession(token) : false;
}

export function requireSession(store: Store): Middleware {
  return async (c, next) => {
    if (!(await hasSession(c, store)))
      throw new AppError("unauthenticated", "Bạn chưa đăng nhập hoặc phiên đã hết hạn. Hãy đăng nhập lại.");
    await next();
  };
}

export async function startSession(c: Context<AppEnv>, { store, config }: Deps) {
  const { token, expiresAt } = await store.createSession();
  setCookie(c, SESSION_COOKIE, token, {
    path: "/",
    httpOnly: true,
    sameSite: "Strict",
    secure: isHttps(c, config),
    expires: new Date(expiresAt),
  });
}

export async function endSession(c: Context<AppEnv>, { store, config }: Deps) {
  const token = getCookie(c, SESSION_COOKIE);
  if (token) await store.endSession(token);
  setCookie(c, SESSION_COOKIE, "", {
    path: "/",
    httpOnly: true,
    sameSite: "Strict",
    secure: isHttps(c, config),
    maxAge: 0,
  });
}
