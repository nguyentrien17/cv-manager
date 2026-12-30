import { reachOf } from "../dashboard/publicLink";

/** Vì sao địa chỉ này không dùng làm địa chỉ công khai được; undefined là dùng được (kể cả để trống). */
export function addressProblem(address: string): string | undefined {
  if (address === "") return undefined;
  if (!URL.canParse(address) || !/^https?:$/.test(new URL(address).protocol))
    return "Địa chỉ phải bắt đầu bằng https://, ví dụ https://ten-cua-ban.pages.dev";
  if (reachOf(new URL(address).hostname) !== "everyone")
    return "Địa chỉ này chỉ mở được trên máy hoặc trong mạng của bạn. Để trống nếu chưa đưa trang lên mạng.";
  return undefined;
}
