import type { CvRecord, Profile } from "../../../cv/schema";
import { type ContactItem, photoVisible, visibleContacts } from "../../../cv/text";

export const publicPath = (slug: string) => `/cv/${slug}`;

type Reach = "everyone" | "same-network" | "this-machine";

/** Ai mở được một địa chỉ của máy chủ này. */
export function reachOf(hostname: string): Reach {
  if (/^(localhost|127(\.\d+){3}|\[::1\])$/.test(hostname)) return "this-machine";
  // Địa chỉ dành riêng cho mạng nội bộ, hoặc tên máy trong mạng (không có dấu chấm).
  if (/^(10|192\.168|169\.254|172\.(1[6-9]|2\d|3[01]))\.|\.local$|^[^.]+$/.test(hostname)) return "same-network";
  return "everyone";
}

export type ShareLink = {
  url: string;
  /** Lý do người khác chưa mở được liên kết; rỗng nghĩa là gửi đi được. */
  problem: string;
  advice: string;
  /** Khắc phục bằng cách điền địa chỉ công khai trong Cài đặt. */
  needsAddress: boolean;
};

const REACH_PROBLEM: Record<Exclude<Reach, "everyone">, string> = {
  "this-machine": "Liên kết này chỉ mở được trên máy của bạn",
  "same-network": "Liên kết này chỉ mở được trong mạng nội bộ của bạn",
};

export function shareLink(cv: Pick<CvRecord, "slug" | "status">, publicBaseUrl: string, origin: string): ShareLink {
  const url = (publicBaseUrl || origin) + publicPath(cv.slug);
  const reach = publicBaseUrl ? "everyone" : reachOf(new URL(origin).hostname);
  const draft = cv.status === "draft";
  if (reach !== "everyone")
    return {
      url,
      problem: REACH_PROBLEM[reach],
      advice: `Muốn gửi cho nhà tuyển dụng, hãy đưa trang lên mạng rồi điền địa chỉ trong Cài đặt.${draft ? " CV này cũng đang là bản nháp." : ""}`,
      needsAddress: true,
    };
  if (draft)
    return {
      url,
      problem: "CV này đang là bản nháp",
      advice: "Người khác chỉ mở được liên kết sau khi bạn công khai CV.",
      needsAddress: false,
    };
  return { url, problem: "", advice: "Mở thử một lần trước khi gửi.", needsAddress: false };
}

/**
 * Trang trên mạng là bản tĩnh đã xuất trước đó, không tự đổi theo máy chủ này. Chỉ đúng khi
 * địa chỉ công khai khác với địa chỉ đang mở trang quản trị.
 */
export function hasStaticCopy(publicBaseUrl: string, origin: string): boolean {
  return publicBaseUrl !== "" && new URL(publicBaseUrl).origin !== origin;
}

const CONTACT_NAME: Record<ContactItem["key"], string> = {
  phone: "số điện thoại",
  email: "email",
  address: "địa chỉ",
  dob: "ngày sinh",
  link: "liên kết",
};

/** Dữ liệu cá nhân người lạ sẽ thấy khi CV công khai, và phần chỉ có trong PDF tải ở trang quản trị. */
export function personalData(profile: Profile, cv: Pick<CvRecord, "content" | "lang">) {
  const onWeb = visibleContacts(profile, cv.content, cv.lang, "web");
  const inPdf = visibleContacts(profile, cv.content, cv.lang, "pdf");
  const photoOnWeb = photoVisible(profile, cv.content, "web");
  return {
    shown: ["họ tên", ...(photoOnWeb ? ["ảnh"] : []), ...onWeb.map((item) => `${CONTACT_NAME[item.key]} ${item.text}`)],
    hidden: [
      ...(!photoOnWeb && photoVisible(profile, cv.content, "pdf") ? ["ảnh"] : []),
      ...inPdf.filter((item) => !onWeb.some((web) => web.key === item.key)).map((item) => CONTACT_NAME[item.key]),
    ],
  };
}

/** Sao chép được cả khi trang mở qua http trong mạng nội bộ, nơi trình duyệt tắt navigator.clipboard. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const field = document.createElement("textarea");
    field.value = text;
    field.style.position = "fixed";
    field.style.opacity = "0";
    document.body.append(field);
    field.select();
    const copied = document.execCommand("copy");
    field.remove();
    return copied;
  }
}
