import type { CvContent, Lang, Profile } from "./schema";

/** Bỏ dấu tiếng Việt, giữ chữ cái gốc. */
export function stripDiacritics(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
}

export function slugify(input: string): string {
  return stripDiacritics(input)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

function pascal(input: string): string {
  return stripDiacritics(input)
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join("");
}

/** Tên tệp nộp cho nhà tuyển dụng, ví dụ CV_NguyenTrien_WebDeveloper.pdf */
export function pdfFileName(profile: Profile, headline: string): string {
  const parts = ["CV", pascal(profile.fullName), pascal(headline)].filter(Boolean);
  return `${parts.join("_").slice(0, 100)}.pdf`;
}

export type TextPart = { bold: boolean; text: string };

/** Tách `**chữ đậm**` thành từng đoạn. Dấu ** không khép kín được giữ nguyên. */
export function parseBold(input: string): TextPart[] {
  const parts: TextPart[] = [];
  let last = 0;
  for (const match of input.matchAll(/\*\*(.+?)\*\*/g)) {
    if (match.index > last) parts.push({ bold: false, text: input.slice(last, match.index) });
    parts.push({ bold: true, text: match[1] });
    last = match.index + match[0].length;
  }
  if (last < input.length) parts.push({ bold: false, text: input.slice(last) });
  return parts;
}

export function plainText(input: string): string {
  return parseBold(input)
    .map((part) => part.text)
    .join("");
}

/** "github.com/abc" thay cho "https://www.github.com/abc/" */
export function prettyUrl(url: string): string {
  return url.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/+$/, "");
}

/** Số di động Việt Nam ở dạng quốc tế: "0912 345 678" thành "+84 912 345 678". Số khác giữ nguyên. */
export function internationalPhone(phone: string): string {
  return /^0\d{9}$/.test(phone.replace(/[\s.-]/g, "")) ? phone.trim().replace(/^0/, "+84 ") : phone;
}

export type ContactItem = {
  key: "phone" | "email" | "address" | "dob" | "link";
  text: string;
  href?: string;
};

export type Surface = "pdf" | "web";

/**
 * Nơi duy nhất quyết định thông tin cá nhân nào được hiện ra.
 * Trang công khai bỏ thêm những mục được đánh dấu "chỉ có trong PDF".
 */
export function visibleContacts(
  profile: Profile,
  content: Pick<CvContent, "show">,
  lang: Lang,
  surface: Surface,
): ContactItem[] {
  const { show } = content;
  const allowed = (key: "phone" | "email" | "address" | "dob") =>
    show[key] && !(surface === "web" && profile.pdfOnly.includes(key));

  const items: ContactItem[] = [];
  if (profile.phone && allowed("phone")) {
    const international = internationalPhone(profile.phone);
    items.push({
      key: "phone",
      text: lang === "en" ? international : profile.phone,
      href: `tel:${international.replace(/[^\d+]/g, "")}`,
    });
  }
  if (profile.email && allowed("email"))
    items.push({ key: "email", text: profile.email, href: `mailto:${profile.email}` });
  if (show.links)
    for (const link of profile.links)
      if (link.url) items.push({ key: "link", text: prettyUrl(link.url), href: link.url });
  const address = lang === "en" ? profile.addressEn || profile.addressVi : profile.addressVi;
  if (address && allowed("address")) items.push({ key: "address", text: address });
  if (profile.dob && allowed("dob")) items.push({ key: "dob", text: profile.dob });
  return items;
}

/** Mẫu Harvard không có chỗ cho ảnh, nên cũng không được đưa tệp ảnh ra ngoài. */
export function photoVisible(profile: Profile, { show, theme }: Pick<CvContent, "show" | "theme">, surface: Surface): boolean {
  if (!profile.photoId || !show.photo || theme.template === "harvard") return false;
  return !(surface === "web" && profile.pdfOnly.includes("photo"));
}

export function displayName(profile: Profile, lang: Lang): string {
  return lang === "en" && profile.fullNameEn ? profile.fullNameEn : profile.fullName;
}
