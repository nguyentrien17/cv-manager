import { X } from "lucide-react";
import { useState } from "react";
import { IconButton } from "../../ui";

const SEEN = "cv-manager:da-xem-meo-in-dam";

/** Bộ nhớ trình duyệt có thể bị chặn; khi đó mẹo chỉ hiện lại ở lần mở sau, không sao cả. */
function seen(): boolean {
  try {
    return localStorage.getItem(SEEN) !== null;
  } catch {
    return false;
  }
}

/** Giải thích cách in đậm đúng một lần, đóng rồi thì thôi. */
export function BoldTip() {
  const [hidden, setHidden] = useState(seen);
  if (hidden) return null;
  return (
    <p className="flex items-start gap-2 rounded-lg bg-brand-soft py-1 pr-1 pl-3 text-sm">
      <span className="min-w-0 flex-1 py-1.5">
        Muốn in đậm thì bôi đen chữ rồi bấm <strong>Ctrl+B</strong> hoặc nút <strong>B</strong> cạnh ô. Trong ô sẽ thấy{" "}
        <span className="whitespace-nowrap">**chữ đậm**</span>, bản in ra là <strong>chữ đậm</strong>.
      </span>
      <IconButton
        label="Đã hiểu, ẩn mẹo này"
        icon={X}
        className="size-8"
        onClick={() => {
          setHidden(true);
          try {
            localStorage.setItem(SEEN, "1");
          } catch {
            // Không lưu được thì mẹo hiện lại ở lần mở sau.
          }
        }}
      />
    </p>
  );
}
