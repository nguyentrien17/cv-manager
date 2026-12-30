import { type FormEvent, useRef, useState } from "react";
import { toast } from "sonner";
import { isPublic } from "../../../cv/publish";
import type { CvRecord } from "../../../cv/schema";
import type { Settings, SettingsInfo } from "../../../shared/api";
import { api, ApiError } from "../../api";
import { queryClient, settingsQuery } from "../../queries";
import { showError, useAction } from "../../shell/actions";
import { FormSection } from "../../shell/page";
import { useSaveShortcut } from "../../shell/saveShortcut";
import { useUnsavedGuard } from "../../shell/unsaved";
import { Button, Field, Select, TextInput } from "../../ui";
import { LANG_LABEL } from "../dashboard/groups";
import { withScheme } from "../profile/form";
import { addressProblem } from "./publicAddress";

export function PublicSection({ settings, cvs }: { settings: SettingsInfo; cvs: CvRecord[] }) {
  const form = useRef<HTMLFormElement>(null);
  const [edits, setEdits] = useState<Partial<Settings>>({});
  const [addressError, setAddressError] = useState<string>();
  const draft: Settings = { defaultCvId: settings.defaultCvId, publicBaseUrl: settings.publicBaseUrl, ...edits };
  const dirty = draft.defaultCvId !== settings.defaultCvId || draft.publicBaseUrl !== settings.publicBaseUrl;
  useUnsavedGuard(dirty);

  const publicCvs = cvs.filter(isPublic);
  // CV mặc định đã bị chuyển về nháp hoặc bỏ vào thùng rác: vẫn phải hiện ra để biết vì sao trang gốc trống.
  const staleDefault = cvs.find((cv) => cv.id === draft.defaultCvId && !isPublic(cv));

  const save = useAction(
    async (next: Settings) => {
      queryClient.setQueryData(settingsQuery.queryKey, await api.updateSettings(next));
      setEdits({});
      toast.success("Đã lưu cài đặt trang công khai");
    },
    (error) => {
      const field = error instanceof ApiError && error.fields.find(({ path }) => path === "publicBaseUrl");
      if (field) setAddressError(field.message);
      else showError(error);
    },
  );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const next = { ...draft, publicBaseUrl: withScheme(draft.publicBaseUrl) };
    const problem = addressProblem(next.publicBaseUrl);
    setEdits(next);
    setAddressError(problem);
    if (!problem) save.mutate(next);
  };

  useSaveShortcut(() => dirty && !save.isPending && form.current?.requestSubmit());

  return (
    <FormSection
      id="trang-cong-khai"
      title="Trang công khai"
      description={<p>Nơi nhà tuyển dụng xem các CV bạn đã công khai.</p>}
    >
      <form ref={form} onSubmit={submit} noValidate className="space-y-4">
        <Field
          label="CV mặc định"
          hint={
            staleDefault
              ? `“${staleDefault.title}” không còn công khai nên địa chỉ gốc đang không mở CV nào.`
              : publicCvs.length === 0
                ? "Chưa có CV nào công khai để chọn."
                : "Mở ra khi người xem chỉ gõ địa chỉ gốc, không kèm tên CV."
          }
        >
          {(control) => (
            <Select
              {...control}
              value={draft.defaultCvId ?? ""}
              onChange={(event) => setEdits({ ...edits, defaultCvId: event.target.value || null })}
            >
              <option value="">Không chọn CV nào</option>
              {staleDefault && (
                <option value={staleDefault.id} disabled>
                  {staleDefault.title} (không còn công khai)
                </option>
              )}
              {publicCvs.map((cv) => (
                <option key={cv.id} value={cv.id}>
                  {cv.title} ({LANG_LABEL[cv.lang]})
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field
          label="Địa chỉ trên mạng"
          error={addressError}
          hint="Dùng khi sao chép liên kết để gửi đi. Để trống nếu bạn chưa đưa trang lên mạng."
        >
          {(control) => (
            <TextInput
              {...control}
              type="url"
              inputMode="url"
              autoComplete="off"
              maxLength={300}
              placeholder="https://ten-cua-ban.pages.dev"
              value={draft.publicBaseUrl}
              onChange={(event) => {
                setEdits({ ...edits, publicBaseUrl: event.target.value });
                setAddressError(undefined);
              }}
            />
          )}
        </Field>
        <Button type="submit" variant="primary" disabled={!dirty} loading={save.isPending}>
          Lưu
        </Button>
      </form>
    </FormSection>
  );
}
