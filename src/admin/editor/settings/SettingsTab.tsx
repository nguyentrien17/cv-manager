import type { ReactNode } from "react";
import { useId } from "react";
import { type Lang, LANGS, type Profile } from "../../../cv/schema";
import { LANG_LABEL } from "../../pages/dashboard/groups";
import { personalData } from "../../pages/dashboard/publicLink";
import { Field, Segmented, Switch, TextArea } from "../../ui";
import { TextField } from "../fields";
import { isTyping } from "../model/history";
import { useEditor, useStore } from "../state";
import { SlugField } from "./SlugField";
import { TranslationField } from "./TranslationField";

export function SettingsTab({ cvId, profile }: { cvId: string; profile: Profile }) {
  const store = useStore();
  const input = useEditor((state) => state.history.present);
  const saved = useEditor((state) => state.base.input);
  const published = input.status === "published";

  return (
    <div className="space-y-7">
      <Group title="Chung">
        <TextField
          path="title"
          label="Tên CV"
          value={input.title}
          hint="Chỉ bạn thấy, để phân biệt các CV với nhau."
        />
        <div data-path="lang">
          <Segmented
            legend="Ngôn ngữ"
            value={input.lang}
            onChange={(lang: Lang) => store.set("lang", lang)}
            options={LANGS.map((lang) => ({ value: lang, label: LANG_LABEL[lang] }))}
          />
          <p className="mt-1 text-sm text-muted">
            Chỉ đổi các nhãn có sẵn, cách hiện họ tên và số điện thoại. Nội dung bạn viết không được tự dịch.
          </p>
        </div>
        <TranslationField cvId={cvId} lang={input.lang} groupId={input.groupId} />
      </Group>

      <Group title="Trang công khai">
        <div data-path="status">
          <Switch
            label="Công khai CV này"
            checked={published}
            onChange={(checked) => store.set("status", checked ? "published" : "draft")}
            hint={<PublishNote published={published} changed={input.status !== saved.status} />}
          />
          <VisibleData profile={profile} input={input} />
        </div>
        <SlugField cvId={cvId} value={input.slug} saved={saved} />
        <div data-path="indexable">
          <Switch
            label="Cho Google tìm thấy trang này"
            checked={input.indexable}
            onChange={(checked) => store.set("indexable", checked)}
            hint={
              input.indexable
                ? "Ai tìm tên bạn trên mạng cũng có thể thấy CV này."
                : "Chỉ người có địa chỉ mới vào được. Nên để tắt nếu bạn chỉ gửi cho nhà tuyển dụng."
            }
          />
        </div>
      </Group>

      <Group title="Ghi chú riêng">
        <Field label="Ghi chú" hideLabel hint="Không bao giờ hiện ra ngoài: không có trong PDF, không có ở trang công khai.">
          {(control) => (
            <TextArea
              {...control}
              data-path="notes"
              rows={4}
              value={input.notes}
              placeholder="Đã gửi công ty nào, ngày nào, mức lương mong muốn…"
              onChange={(event) =>
                store.set(
                  "notes",
                  event.target.value,
                  isTyping((event.nativeEvent as InputEvent).inputType, input.notes, event.target.value),
                )
              }
            />
          )}
        </Field>
      </Group>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="space-y-4">
      <h2 id={id} className="font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}

function PublishNote({ published, changed }: { published: boolean; changed: boolean }) {
  return (
    <>
      {published
        ? "Ai có địa chỉ đều xem được, không cần đăng nhập. Mỗi lần bấm Lưu, trang công khai đổi theo ngay."
        : "Đang là bản nháp: chỉ bạn xem được khi đã đăng nhập."}
      {changed && (
        <strong className="mt-0.5 block font-semibold text-warn">
          {published ? "Bấm Lưu thì trang mới được công khai." : "Bấm Lưu thì trang mới ngừng công khai."}
        </strong>
      )}
    </>
  );
}

function VisibleData({ profile, input }: { profile: Profile; input: Parameters<typeof personalData>[1] }) {
  const { shown, hidden } = personalData(profile, input);
  return (
    <p className="mt-1 text-sm text-muted">
      Người xem thấy {shown.join(", ")}.{hidden.length > 0 && ` Chỉ có trong PDF bạn tự tải: ${hidden.join(", ")}.`}
    </p>
  );
}
