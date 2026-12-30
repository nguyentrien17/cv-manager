import type { CSSProperties } from "react";
import { accentVars } from "../color";
import { fontStack } from "../fonts";
import type { CvContent, Entry, Lang, Section, SubEntry } from "../schema";
import { parseBold } from "../text";

export const LABELS = {
  vi: { tech: "Công nghệ", contact: "Liên hệ", dob: "Ngày sinh" },
  en: { tech: "Tech", contact: "Contact", dob: "Date of birth" },
} satisfies Record<Lang, Record<string, string>>;

/** Dòng chữ có hỗ trợ `**in đậm**`. React tự thoát ký tự HTML. */
export function Rich({ text }: { text: string }) {
  return parseBold(text).map((part, index) => (part.bold ? <strong key={index}>{part.text}</strong> : part.text));
}

export function themeStyle({ theme }: Pick<CvContent, "theme">): CSSProperties {
  return {
    // Mẫu Harvard luôn đen trắng, dù màu nhấn đang chọn là gì.
    ...accentVars(theme.template === "harvard" ? "#111111" : theme.accent),
    "--font": fontStack(theme.font),
    "--scale": String(theme.scale),
  } as CSSProperties;
}

const filled = (value: string) => value.trim() !== "";

function hasSubEntry(entry: SubEntry): boolean {
  return (
    [entry.title, entry.subtitle, entry.period, entry.tech, entry.summary].some(filled) || entry.bullets.some(filled)
  );
}

function cleanSub<T extends SubEntry>(entry: T): T {
  return { ...entry, bullets: entry.bullets.filter(filled) };
}

/** Bỏ phần đang ẩn và ô để trống, để bản in không có dòng thừa. */
export function printableSections(content: CvContent): Section[] {
  const result: Section[] = [];
  for (const section of content.sections) {
    if (!section.visible) continue;
    switch (section.kind) {
      case "text":
        if (filled(section.text)) result.push(section);
        break;
      case "skills": {
        const groups = section.groups.filter((g) => filled(g.items) || filled(g.name));
        if (groups.length) result.push({ ...section, groups });
        break;
      }
      case "list": {
        const items = section.items.filter(filled);
        if (items.length) result.push({ ...section, items });
        break;
      }
      case "entries": {
        const entries = section.entries
          .filter((e) => e.visible)
          .map(
            (e): Entry => ({
              ...cleanSub(e),
              children: e.children.filter((c) => c.visible && hasSubEntry(c)).map(cleanSub),
            }),
          )
          .filter((e) => hasSubEntry(e) || e.children.length > 0);
        if (entries.length) result.push({ ...section, entries });
        break;
      }
    }
  }
  return result;
}

/** Tách đoạn văn theo dòng trống hoặc xuống dòng. */
export function paragraphs(text: string): string[] {
  return text
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/**
 * Tách "React, Node.js (Express, NestJS), MySQL" thành từng kỹ năng,
 * không cắt ở dấu phẩy nằm trong ngoặc.
 */
export function splitItems(items: string): string[] {
  const result: string[] = [];
  let depth = 0;
  let current = "";
  for (const char of items) {
    if (char === "(") depth++;
    if (char === ")") depth = Math.max(0, depth - 1);
    if (char === "," && depth === 0) {
      result.push(current);
      current = "";
    } else current += char;
  }
  result.push(current);
  return result.map((item) => item.trim()).filter(Boolean);
}
