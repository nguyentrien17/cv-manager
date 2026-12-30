import { useNavigate } from "@tanstack/react-router";
import { type FormEvent, useId, useRef, useState } from "react";
import { type CvRecord, type Lang, LANGS } from "../../../cv/schema";
import { api } from "../../api";
import { putCv } from "../../queries";
import { useAction } from "../../shell/actions";
import { Button, Field, Modal, Segmented, Select, TextInput } from "../../ui";
import { LANG_LABEL, LANG_NAME } from "./groups";
import { newCvInput } from "./newCv";

export function CreateCvDialog({
  onClose,
  sources,
  takenSlugs,
}: {
  onClose: () => void;
  /** Các CV có thể chép nội dung. */
  sources: CvRecord[];
  takenSlugs: string[];
}) {
  const navigate = useNavigate();
  const formId = useId();
  const nameInput = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [missing, setMissing] = useState(false);
  const [lang, setLang] = useState<Lang>("vi");
  const [sourceId, setSourceId] = useState("");
  const source = sources.find((cv) => cv.id === sourceId);

  const create = useAction(async () => {
    const created = await api.createCv(newCvInput({ title, lang, source, takenSlugs }));
    putCv(created);
    await navigate({ to: "/cv/$id", params: { id: created.id } });
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const empty = title.trim() === "";
    setMissing(empty);
    if (empty) nameInput.current?.focus();
    else create.mutate();
  };

  return (
    <Modal
      open
      onOpenChange={onClose}
      title="Tạo CV mới"
      footer={
        <>
          <Button onClick={onClose}>Huỷ</Button>
          <Button type="submit" form={formId} variant="primary" loading={create.isPending}>
            Tạo và mở trang soạn
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} noValidate className="space-y-5">
        <Field
          label="Tên CV"
          hint="Chỉ bạn thấy tên này. Ví dụ: Lập trình viên web, Nhân viên IT."
          error={missing ? "Đặt tên để phân biệt với các CV khác." : undefined}
        >
          {(control) => (
            <TextInput
              {...control}
              ref={nameInput}
              autoFocus
              maxLength={120}
              autoComplete="off"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                setMissing(false);
              }}
            />
          )}
        </Field>
        <Field
          label="Bắt đầu từ"
          hint={
            source && source.lang !== lang
              ? `Nội dung được chép nguyên văn ${LANG_NAME[source.lang]}, bạn cần dịch lại.`
              : undefined
          }
        >
          {(control) => (
            <Select
              {...control}
              value={sourceId}
              onChange={(event) => {
                setSourceId(event.target.value);
                const picked = sources.find((cv) => cv.id === event.target.value);
                if (picked) setLang(picked.lang);
              }}
            >
              <option value="">CV trống, có sẵn các mục</option>
              {sources.length > 0 && (
                <optgroup label="Chép nội dung từ">
                  {sources.map((cv) => (
                    <option key={cv.id} value={cv.id}>
                      {cv.title} ({LANG_LABEL[cv.lang]})
                    </option>
                  ))}
                </optgroup>
              )}
            </Select>
          )}
        </Field>
        <Segmented
          legend="Ngôn ngữ của CV"
          value={lang}
          options={LANGS.map((value) => ({ value, label: LANG_LABEL[value] }))}
          onChange={setLang}
        />
      </form>
    </Modal>
  );
}
