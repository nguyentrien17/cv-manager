import { createHash } from "node:crypto";

export type PhotoType = "image/png" | "image/jpeg" | "image/webp";

/**
 * Nhận dạng ảnh theo những byte đầu tệp, không tin tên tệp hay kiểu do trình duyệt khai.
 * SVG không được nhận vì có thể chứa mã chạy được.
 */
export function sniffImage(bytes: Uint8Array): PhotoType | null {
  const startsWith = (signature: number[], offset = 0) => signature.every((byte, i) => bytes[offset + i] === byte);
  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith([0xff, 0xd8, 0xff])) return "image/jpeg";
  // "RIFF" + 4 byte độ dài + "WEBP"
  if (startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  return null;
}

/** Mã ảnh lấy từ nội dung: cùng một ảnh thì cùng mã, đổi ảnh thì địa chỉ cũng đổi. */
export function photoIdOf(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}
