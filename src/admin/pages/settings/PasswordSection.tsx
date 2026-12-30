import { type ComponentProps, type FormEvent, useRef, useState } from "react";
import { toast } from "sonner";
import { MIN_PASSWORD_LENGTH } from "../../../shared/api";
import { api, ApiError } from "../../api";
import { showError, useAction } from "../../shell/actions";
import { FormSection } from "../../shell/page";
import { PasswordInput } from "../../shell/PasswordInput";
import { formatWait } from "../../shell/time";
import { Button, Field } from "../../ui";
import { checkPasswords, type Passwords } from "./passwords";

const EMPTY: Passwords = { current: "", next: "", repeat: "" };

export function PasswordSection() {
  const form = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<Partial<Passwords>>({});

  const showErrors = (next: Partial<Passwords>) => {
    setErrors(next);
    requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
  };

  const change = useAction(
    async () => {
      await api.changePassword({ current: values.current, next: values.next });
      setValues(EMPTY);
      toast.success("Đã đổi mật khẩu", { description: "Các máy và trình duyệt khác phải đăng nhập lại." });
    },
    (error) => {
      if (!(error instanceof ApiError)) return showError(error);
      const wait = error.retryAfterSeconds;
      if (error.code === "bad_password") showErrors({ current: "Mật khẩu hiện tại không đúng." });
      else if (error.code === "rate_limited" && wait)
        showErrors({ current: `Nhập sai quá nhiều lần. Thử lại sau ${formatWait(wait)}.` });
      else if (error.fields.length > 0) showErrors({ next: error.fields[0].message });
      else showError(error);
    },
  );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const problems = checkPasswords(values);
    if (Object.keys(problems).length > 0) return showErrors(problems);
    setErrors({});
    change.mutate();
  };

  const field = (key: keyof Passwords, label: string, props: ComponentProps<typeof PasswordInput>, hint?: string) => (
    <Field label={label} error={errors[key]} hint={hint}>
      {(control) => (
        <PasswordInput
          {...control}
          {...props}
          value={values[key]}
          onChange={(event) => {
            setValues({ ...values, [key]: event.target.value });
            setErrors({ ...errors, [key]: undefined });
          }}
        />
      )}
    </Field>
  );

  return (
    <FormSection title="Đổi mật khẩu" description={<p>Mật khẩu dùng để vào trang quản trị này.</p>}>
      <form ref={form} onSubmit={submit} noValidate className="max-w-md space-y-4">
        {/* Để trình quản lý mật khẩu cập nhật đúng mục đã lưu lúc đăng nhập. */}
        <input type="text" name="username" autoComplete="username" value="cv-manager" readOnly hidden />
        {field("current", "Mật khẩu hiện tại", { autoComplete: "current-password" })}
        {field("next", "Mật khẩu mới", { autoComplete: "new-password" }, `Ít nhất ${MIN_PASSWORD_LENGTH} ký tự.`)}
        {field("repeat", "Nhập lại mật khẩu mới", { autoComplete: "new-password" })}
        <Button type="submit" loading={change.isPending}>
          Đổi mật khẩu
        </Button>
      </form>
    </FormSection>
  );
}
