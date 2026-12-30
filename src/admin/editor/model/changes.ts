import type { CvInput, Section } from "../../../cv/schema";
import { sameValue, tidyCv } from "./compare";

const SETTING_NAMES: [keyof CvInput, string][] = [
  ["title", "tên CV"],
  ["slug", "địa chỉ công khai"],
  ["lang", "ngôn ngữ"],
  ["status", "trạng thái công khai"],
  ["groupId", "liên kết bản dịch"],
  ["indexable", "cho phép tìm kiếm"],
  ["notes", "ghi chú riêng"],
];

const nameOf = (section: Section) => `mục “${section.title.trim() || "chưa đặt tên"}”`;

/**
 * Kể ngắn gọn hai bản khác nhau ở đâu, để người dùng chọn được nên giữ bản nào.
 * `to` là bản được mô tả: "thêm" nghĩa là có trong `to` mà không có trong `from`.
 */
export function describeChanges(from: CvInput, to: CvInput): string[] {
  const a = tidyCv(from);
  const b = tidyCv(to);
  const changes = SETTING_NAMES.filter(([key]) => a[key] !== b[key]).map(([, name]) => name);
  if (a.content.headline !== b.content.headline) changes.push("vị trí ứng tuyển");
  if (!sameValue(a.content.theme, b.content.theme)) changes.push("giao diện");
  if (!sameValue(a.content.show, b.content.show)) changes.push("thông tin cá nhân được hiện");

  const old = new Map(a.content.sections.map((section) => [section.id, section]));
  for (const section of b.content.sections) {
    const before = old.get(section.id);
    old.delete(section.id);
    if (!before) changes.push(`thêm ${nameOf(section)}`);
    else if (!sameValue(before, section)) changes.push(nameOf(section));
  }
  for (const section of old.values()) changes.push(`bớt ${nameOf(section)}`);

  const kept = new Set(b.content.sections.map((section) => section.id));
  const order = a.content.sections.filter((section) => kept.has(section.id)).map((section) => section.id);
  const next = b.content.sections.filter((section) => order.includes(section.id)).map((section) => section.id);
  if (order.join() !== next.join()) changes.push("thứ tự các mục");
  return changes;
}
