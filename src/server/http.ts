import type { HttpBindings } from "@hono/node-server";
import type { Context } from "hono";
import type { z } from "zod";
import { renderMessageHtml } from "../cv/render/html";
import { type CvContent, type CvInput, cvInputSchema, type CvRecord, type Profile } from "../cv/schema";
import { photoVisible, type Surface, visibleContacts } from "../cv/text";
import type { Config } from "./config";
import { AppError } from "./errors";
import { fontFaceCss } from "./fonts";
import type { PdfService, Photo, Store } from "./types";
import { parseInput } from "./validation";

export type Deps = { store: Store; pdf: PdfService; config: Config };

/** `incoming` chỉ có khi chạy trên máy chủ thật, không có khi gọi thẳng app.request(). */
export type AppEnv = { Bindings: Partial<HttpBindings> };

export const fontHref = (file: string) => `/fonts/${file}`;

export async function readJson<T>(c: Context, schema: z.ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError("invalid", "Dữ liệu gửi lên không phải JSON hợp lệ.");
  }
  return parseInput(schema, body);
}

/** Trang báo ngắn cho người xem: không tìm thấy, chưa có trang chính, máy chủ lỗi… */
export function messagePage(c: Context, status: 200 | 404 | 500 | 503, title: string, message: string) {
  c.header("Cache-Control", "no-store");
  c.header("X-Robots-Tag", "noindex");
  return c.html(renderMessageHtml({ title, message, fontCss: fontFaceCss("be-vietnam", fontHref) }), status);
}

export function sendFile(c: Context, bytes: Uint8Array, type: string, disposition?: string) {
  c.header("Content-Type", type);
  if (disposition) c.header("Content-Disposition", disposition);
  return c.body(Buffer.from(bytes));
}

/** Ảnh được phép hiện ở nơi này; null nếu CV không dùng ảnh hoặc ảnh chỉ dành cho PDF. */
export async function visiblePhoto(
  store: Store,
  profile: Profile,
  content: CvContent,
  surface: Surface,
): Promise<Photo | null> {
  return profile.photoId && photoVisible(profile, content, surface) ? store.getPhoto(profile.photoId) : null;
}

/**
 * Bỏ hẳn thông tin riêng trước khi đưa cho phần dựng trang và in PDF, thay vì trông chờ các phần đó
 * tự lọc: mẫu CV viết sau này có quên kiểm tra cũng không làm lộ được.
 */
export function withoutPrivateData(profile: Profile, cv: CvRecord): { profile: Profile; cv: CvInput } {
  const shown = new Set(visibleContacts(profile, cv.content, cv.lang, "web").map((item) => item.key));
  return {
    profile: {
      ...profile,
      phone: shown.has("phone") ? profile.phone : "",
      email: shown.has("email") ? profile.email : "",
      dob: shown.has("dob") ? profile.dob : "",
      addressVi: shown.has("address") ? profile.addressVi : "",
      addressEn: shown.has("address") ? profile.addressEn : "",
      links: shown.has("link") ? profile.links : [],
      photoId: photoVisible(profile, cv.content, "web") ? profile.photoId : null,
    },
    cv: { ...cvInputSchema.parse(cv), notes: "" },
  };
}
