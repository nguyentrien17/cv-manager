/** Nối tên lớp, bỏ qua giá trị rỗng. */
export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}
