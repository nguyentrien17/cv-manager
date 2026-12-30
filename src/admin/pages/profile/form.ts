import { EMPTY_PROFILE, type Profile, profileSchema } from "../../../cv/schema";
import type { FieldError } from "../../../shared/api";

/** Lỗi theo vị trí ô nhập, cùng cách viết với `FieldError.path`: "email", "links.0.url". */
export type Errors = Readonly<Record<string, string>>;

export type PrivateField = Profile["pdfOnly"][number];

/** Thứ tự trong pdfOnly không mang ý nghĩa, nên bật rồi tắt lại không bị tính là có thay đổi. */
const comparable = (profile: Profile) => JSON.stringify({ ...profile, pdfOnly: [...profile.pdfOnly].sort() });
export const sameProfile = (a: Profile, b: Profile) => comparable(a) === comparable(b);

/** Các ô khác với bản đã lưu. */
export function changedFields(draft: Profile, saved: Profile): Partial<Profile> {
  const keys = Object.keys(draft) as (keyof Profile)[];
  return Object.fromEntries(
    keys.filter((key) => !sameProfile({ ...saved, [key]: draft[key] }, saved)).map((key) => [key, draft[key]]),
  );
}

/** Hồ sơ mới mang tên tạm "Họ và tên". Hiện thành ô trống để không bị tưởng là đã điền rồi đem công khai. */
export const withoutStandInName = (profile: Profile): Profile =>
  profile.fullName === EMPTY_PROFILE.fullName ? { ...profile, fullName: "" } : profile;

/** "github.com/abc" thành "https://github.com/abc": địa chỉ chép từ nơi khác thường thiếu phần đầu. */
export function withScheme(url: string): string {
  const trimmed = url.trim();
  return /^[\w-]+(\.[\w-]+)+(?=[/?#:]|$)/.test(trimmed) ? `https://${trimmed}` : trimmed;
}

/** Dọn trước khi lưu: bỏ khoảng trắng thừa và những dòng liên kết còn để trống. */
export function tidyProfile(draft: Profile): Profile {
  return {
    ...draft,
    fullName: draft.fullName.trim(),
    fullNameEn: draft.fullNameEn.trim(),
    email: draft.email.trim(),
    phone: draft.phone.trim(),
    dob: draft.dob.trim(),
    addressVi: draft.addressVi.trim(),
    addressEn: draft.addressEn.trim(),
    links: draft.links
      .map((link) => ({ ...link, label: link.label.trim(), url: withScheme(link.url) }))
      .filter((link) => link.label || link.url),
  };
}

export function toErrors(fields: FieldError[]): Errors {
  // Mỗi ô chỉ hiện lỗi đầu tiên, nên duyệt ngược để lỗi đứng trước ghi đè lỗi đứng sau.
  return Object.fromEntries(fields.toReversed().map(({ path, message }) => [path, message]));
}

/** Trả về null khi lưu được. */
export function checkProfile(profile: Profile): Errors | null {
  const result = profileSchema.safeParse(profile, {
    error: (issue) => (issue.code === "too_big" ? `Tối đa ${issue.maximum} ký tự` : undefined),
  });
  const problems = (result.error?.issues ?? []).map((issue) => ({ path: issue.path.join("."), message: issue.message }));
  profile.links.forEach((link, index) => {
    if (!link.url) problems.push({ path: `links.${index}.url`, message: "Thêm địa chỉ, hoặc xoá dòng này" });
  });
  return problems.length > 0 ? toErrors(problems) : null;
}

export function dropErrors(errors: Errors, isStale: (path: string) => boolean): Errors {
  const left = Object.entries(errors).filter(([path]) => !isStale(path));
  return left.length === Object.keys(errors).length ? errors : Object.fromEntries(left);
}
