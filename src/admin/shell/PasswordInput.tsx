import { Eye, EyeOff } from "lucide-react";
import { type ComponentProps, useState } from "react";
import { IconButton, TextInput } from "../ui";

/** Ô mật khẩu có nút hiện/ẩn, để kiểm tra lại khi bộ gõ tiếng Việt chen dấu vào. */
export function PasswordInput(props: Omit<ComponentProps<typeof TextInput>, "type" | "className">) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <TextInput
        {...props}
        type={shown ? "text" : "password"}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className="pr-12"
      />
      <IconButton
        label={shown ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
        icon={shown ? EyeOff : Eye}
        onClick={() => setShown(!shown)}
        className="absolute inset-y-0 right-0.5 my-auto"
      />
    </div>
  );
}
