import { z } from "zod";
import type { FieldError, Settings } from "../shared/api";
import { AppError } from "./errors";

/** Câu báo lỗi cho các ràng buộc không có câu riêng trong schema; câu mặc định của zod là tiếng Anh. */
function describe(issue: z.core.$ZodRawIssue): string {
  switch (issue.code) {
    case "too_big":
      if (issue.origin === "string") return `Tối đa ${issue.maximum} ký tự`;
      if (issue.origin === "array") return `Tối đa ${issue.maximum} mục`;
      return `Không được lớn hơn ${issue.maximum}`;
    case "too_small":
      if (issue.origin === "string") return `Cần ít nhất ${issue.minimum} ký tự`;
      return `Không được nhỏ hơn ${issue.minimum}`;
    case "invalid_type":
      return issue.input === undefined ? "Thiếu giá trị" : "Sai kiểu dữ liệu";
    case "invalid_union":
      // Ô email nhận "" hoặc một địa chỉ: câu của lựa chọn cuối mới là câu người dùng cần đọc.
      return issue.errors.flat().at(-1)?.message ?? "Giá trị không hợp lệ";
    default:
      return "Giá trị không hợp lệ";
  }
}

/** Kiểm tra dữ liệu từ bên ngoài; sai thì ném AppError "invalid" kèm vị trí từng ô. */
export function parseInput<T>(schema: z.ZodType<T>, data: unknown, intro = "Dữ liệu chưa hợp lệ"): T {
  const result = schema.safeParse(data, { error: describe });
  if (result.success) return result.data;
  const fields: FieldError[] = result.error.issues.map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
  }));
  const more = fields.length > 1 ? ` (và ${fields.length - 1} chỗ khác)` : "";
  throw new AppError("invalid", `${intro}: ${fields[0].message}${more}.`, { fields });
}

/** "https://vi-du.dev/cv/?a=1" thành "https://vi-du.dev/cv": phần sau được ghép thẳng đường dẫn vào. */
const publicBaseUrl = z
  .string()
  .trim()
  .max(300)
  .transform((value, ctx) => {
    if (value === "") return "";
    const url = URL.canParse(value) ? new URL(value) : null;
    if (url?.protocol === "https:" || url?.protocol === "http:") return (url.origin + url.pathname).replace(/\/+$/, "");
    ctx.addIssue({ code: "custom", message: "Địa chỉ phải bắt đầu bằng http:// hoặc https://" });
    return z.NEVER;
  });

export const settingsSchema: z.ZodType<Settings> = z.object({
  defaultCvId: z.string().max(64).nullable(),
  publicBaseUrl,
});
