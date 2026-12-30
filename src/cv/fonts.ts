import type { FontId } from "./schema";

/** Cả ba phông đều có đủ dấu tiếng Việt và được phục vụ từ chính máy chủ này. */
export const FONT_INFO: Record<FontId, { label: string; stack: string }> = {
  "be-vietnam": { label: "Be Vietnam Pro", stack: '"Be Vietnam Pro", "Segoe UI", Arial, sans-serif' },
  inter: { label: "Inter", stack: '"Inter", "Segoe UI", Arial, sans-serif' },
  "source-serif": { label: "Source Serif 4", stack: '"Source Serif 4", Georgia, "Times New Roman", serif' },
};

export function fontStack(font: FontId): string {
  return FONT_INFO[font].stack;
}
