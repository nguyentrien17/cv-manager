import { useMutation } from "@tanstack/react-query";
import { type ComponentProps, type FormEvent, type ReactNode, useRef, useState } from "react";
import { toast } from "sonner";
import type { Profile } from "../../cv/schema";
import { api, ApiError } from "../api";
import { profileQuery, queryClient, useCvs, useProfile, useSettings } from "../queries";
import { RESUMABLE, showError } from "../shell/actions";
import { FormPanel, FormSection, LoadError, PageHeading } from "../shell/page";
import { useSaveShortcut } from "../shell/saveShortcut";
import { useUnsavedGuard } from "../shell/unsaved";
import { Field, Spinner, TextInput } from "../ui";
import { hasStaticCopy } from "./dashboard/publicLink";
import {
  changedFields,
  checkProfile,
  dropErrors,
  type Errors,
  type PrivateField,
  sameProfile,
  tidyProfile,
  toErrors,
  withoutStandInName,
} from "./profile/form";
import { LinksField } from "./profile/LinksField";
import { PhotoField } from "./profile/PhotoField";
import { SaveBar } from "./profile/SaveBar";
import { VisibilitySelect } from "./profile/VisibilitySelect";

export function ProfilePage() {
  const profile = useProfile();
  return (
    <>
      <PageHeading title="Thông tin cá nhân" />
      {profile.isPending ? (
        <Spinner />
      ) : !profile.data ? (
        <LoadError error={profile.error} onRetry={() => void profile.refetch()} />
      ) : (
        <ProfileForm saved={withoutStandInName(profile.data)} />
      )}
    </>
  );
}

type TextKey = "fullName" | "fullNameEn" | "email" | "phone" | "dob" | "addressVi" | "addressEn";

function ProfileForm({ saved }: { saved: Profile }) {
  const cvs = (useCvs().data ?? []).filter((cv) => cv.deletedAt === null);
  const publicBaseUrl = useSettings().data?.publicBaseUrl ?? "";
  const form = useRef<HTMLFormElement>(null);
  // Chỉ giữ phần đã sửa, đặt chồng lên bản đã lưu: dữ liệu tải lại ở nền không xoá mất chữ đang gõ.
  const [edits, setEdits] = useState<Partial<Profile>>({});
  const [errors, setErrors] = useState<Errors>({});
  const draft: Profile = { ...saved, ...edits };
  const dirty = !sameProfile(draft, saved);
  useUnsavedGuard(dirty);

  const showErrors = (next: Errors) => {
    setErrors(next);
    requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
  };

  const save = useMutation({
    // Đặt đúng các ô vừa sửa lên bản mới nhất, để không trả lại giá trị cũ cho những ô đã đổi ở thẻ hay máy khác.
    mutationFn: async (changes: Partial<Profile>) => api.updateProfile({ ...(await api.getProfile()), ...changes }),
    meta: RESUMABLE,
    onSuccess: (profile, sent) => {
      queryClient.setQueryData(profileQuery.queryKey, profile);
      // Gõ thêm trong lúc chờ máy chủ thì phần gõ thêm vẫn là thay đổi chưa lưu.
      setEdits((now) => (now === sent ? {} : now));
      toast.success("Đã lưu cho tất cả CV", {
        description: hasStaticCopy(publicBaseUrl, location.origin)
          ? "Trang đã đưa lên mạng chỉ đổi sau khi bạn xuất trang tĩnh và tải lên lại."
          : undefined,
      });
    },
    onError: (error) => {
      if (error instanceof ApiError && error.fields.length > 0) showErrors(toErrors(error.fields));
      showError(error);
    },
  });

  const set = <Key extends keyof Profile>(key: Key, value: Profile[Key]) => {
    setEdits((now) => ({ ...now, [key]: value }));
    setErrors((now) => dropErrors(now, (path) => path === key));
  };
  const setPdfOnly = (field: PrivateField, pdfOnly: boolean) =>
    set("pdfOnly", pdfOnly ? [...draft.pdfOnly, field] : draft.pdfOnly.filter((item) => item !== field));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const next = tidyProfile(draft);
    const changes = changedFields(next, saved);
    setEdits(changes);
    const problems = checkProfile(next);
    if (problems) return showErrors(problems);
    setErrors({});
    save.mutate(changes);
  };

  useSaveShortcut(() => dirty && !save.isPending && form.current?.requestSubmit());

  const text = (key: TextKey, label: string, props: ComponentProps<typeof TextInput>, hint?: ReactNode) => (
    <Field label={label} hint={hint} error={errors[key]}>
      {(control) => (
        <TextInput {...control} name={key} value={draft[key]} onChange={(event) => set(key, event.target.value)} {...props} />
      )}
    </Field>
  );
  const visibility = (field: PrivateField, of: string) => (
    <VisibilitySelect of={of} pdfOnly={draft.pdfOnly.includes(field)} onChange={(pdfOnly) => setPdfOnly(field, pdfOnly)} />
  );

  return (
    <form ref={form} onSubmit={submit} noValidate>
      <p className="mb-4 text-muted">
        Dùng chung cho mọi CV: sửa một lần ở đây thì tất cả CV, trang công khai và PDF cùng đổi theo.
      </p>
      <FormPanel>
        <FormSection title="Họ tên">
          <div className="grid gap-4 sm:grid-cols-2">
            {text("fullName", "Họ và tên", { autoComplete: "name", maxLength: 80, required: true })}
            {text("fullNameEn", "Tên trên CV tiếng Anh", { autoComplete: "off", maxLength: 80 }, "Để trống thì dùng họ và tên tiếng Việt.")}
          </div>
        </FormSection>

        <FormSection title="Ảnh">
          <PhotoField
            photoId={draft.photoId}
            pdfOnly={draft.pdfOnly.includes("photo")}
            onChange={(photoId) => set("photoId", photoId)}
            onVisibility={(pdfOnly) => setPdfOnly("photo", pdfOnly)}
          />
        </FormSection>

        <FormSection
          title="Liên hệ"
          description={
            <>
              <p>Trang công khai mở được với bất kỳ ai có liên kết. Mục nào không muốn người lạ thấy thì chọn “Chỉ trong PDF”.</p>
              <p>PDF mà người xem tải từ trang công khai cũng bỏ các mục đó. Chỉ PDF bạn tải ở trang quản trị này mới có đủ.</p>
            </>
          }
        >
          <ContactRow>
            {text("phone", "Số điện thoại", { type: "tel", autoComplete: "tel", maxLength: 30 })}
            {visibility("phone", "Số điện thoại")}
          </ContactRow>
          <ContactRow>
            {text("email", "Email", { type: "email", autoComplete: "email", maxLength: 200 })}
            {visibility("email", "Email")}
          </ContactRow>
          <ContactRow>
            {text("dob", "Ngày sinh", { autoComplete: "bday", maxLength: 20 }, "In đúng như bạn gõ, ví dụ 01/01/2000.")}
            {visibility("dob", "Ngày sinh")}
          </ContactRow>
          <ContactRow>
            <div className="space-y-4">
              {text("addressVi", "Địa chỉ", { autoComplete: "street-address", maxLength: 160 })}
              {text("addressEn", "Địa chỉ trên CV tiếng Anh", { autoComplete: "off", maxLength: 160 }, "Để trống thì dùng địa chỉ ở trên.")}
            </div>
            {visibility("address", "Địa chỉ")}
          </ContactRow>
        </FormSection>

        <FormSection title="Liên kết" description={<p>GitHub, trang cá nhân… Hiện ở cả PDF và trang công khai.</p>}>
          <LinksField
            links={draft.links}
            errors={errors}
            onChange={(links, reordered) => {
              set("links", links);
              setErrors((now) =>
                dropErrors(now, (path) => {
                  const index = Number(/^links\.(\d+)\./.exec(path)?.[1] ?? -1);
                  return index >= 0 && (reordered || links[index] !== draft.links[index]);
                }),
              );
            }}
          />
        </FormSection>
      </FormPanel>

      {dirty && (
        <SaveBar
          note={
            cvs.length === 0
              ? "Áp dụng cho mọi CV bạn sẽ tạo."
              : `Áp dụng cho cả ${cvs.length} CV, trong đó ${cvs.filter((cv) => cv.status === "published").length} CV đang công khai.`
          }
          saving={save.isPending}
          onDiscard={() => {
            setEdits({});
            setErrors({});
          }}
        />
      )}
    </form>
  );
}

/** Ô nhập bên trái, nơi hiển thị bên phải; điện thoại thì xếp dọc. */
function ContactRow({ children }: { children: ReactNode }) {
  return <div className="grid gap-x-4 gap-y-2 pb-2 sm:grid-cols-[minmax(0,1fr)_17rem] sm:pb-0">{children}</div>;
}
