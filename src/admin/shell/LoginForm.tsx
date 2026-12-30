import { useMutation } from "@tanstack/react-query";
import { type FormEvent, useRef, useState } from "react";
import { api, ApiError, errorMessage } from "../api";
import { queryClient, sessionQuery } from "../queries";
import { Button, Field } from "../ui";
import { PasswordInput } from "./PasswordInput";
import { formatWait, useCountdown } from "./time";

function describe(error: Error): string {
  if (!(error instanceof ApiError)) return errorMessage(error);
  switch (error.code) {
    case "bad_password":
      return "Mật khẩu không đúng. Kiểm tra phím Caps Lock và tắt bộ gõ tiếng Việt rồi nhập lại.";
    case "rate_limited":
      return "Nhập sai quá nhiều lần nên tạm khoá đăng nhập.";
    default:
      return error.message;
  }
}

/** Dùng cho cả trang đăng nhập và hộp đăng nhập lại khi hết phiên. */
export function LoginForm({ onSuccess }: { onSuccess: () => void }) {
  const [password, setPassword] = useState("");
  const [missing, setMissing] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const { secondsLeft, start } = useCountdown();

  const login = useMutation({
    mutationFn: (value: string) => api.login(value),
    onSuccess: () => {
      queryClient.setQueryData(sessionQuery.queryKey, { authenticated: true, passwordSet: true });
      onSuccess();
    },
    onError: (error) => {
      if (error instanceof ApiError && error.retryAfterSeconds) start(error.retryAfterSeconds);
      input.current?.select();
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setMissing(password === "");
    if (password === "") input.current?.focus();
    else if (secondsLeft === 0) login.mutate(password);
  };

  const lockOver = login.error instanceof ApiError && login.error.code === "rate_limited" && secondsLeft === 0;
  const error = missing ? "Nhập mật khẩu để tiếp tục." : login.error && !lockOver ? describe(login.error) : undefined;

  return (
    <form onSubmit={submit} noValidate>
      {/* Trình quản lý mật khẩu cần một tên tài khoản để lưu và điền đúng mục. */}
      <input type="text" name="username" autoComplete="username" value="cv-manager" readOnly hidden />
      <div aria-live="polite">
        <Field label="Mật khẩu" error={error}>
          {(control) => (
            <PasswordInput
              {...control}
              ref={input}
              name="password"
              autoComplete="current-password"
              autoFocus
              // Hộp này có thể mở đè lên một hộp khác; hộp dưới giành lại tiêu điểm nên autoFocus không đủ.
              data-first-focus
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                setMissing(false);
              }}
            />
          )}
        </Field>
      </div>
      <Button type="submit" variant="primary" className="mt-4 w-full" loading={login.isPending} disabled={secondsLeft > 0}>
        {secondsLeft > 0 ? `Thử lại sau ${formatWait(secondsLeft)}` : "Đăng nhập"}
      </Button>
    </form>
  );
}
