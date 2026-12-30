import { memo, useId, useMemo } from "react";
import { type CvContent, type CvInput, type Profile, type TemplateId, TEMPLATES } from "../../../cv/schema";
import { cx } from "../../ui";
import { withTemplate } from "../model/sections";
import { A4Sheet } from "../preview/A4Sheet";
import { useStore } from "../state";
import { TEMPLATE_INFO } from "./labels";

/** Các mẫu hiện bằng chính nội dung CV này, nên chọn xong thấy đúng như hình. */
export function TemplatePicker({ value, input, profile }: { value: TemplateId; input: CvInput; profile: Profile }) {
  const store = useStore();
  const name = useId();
  return (
    <div role="radiogroup" aria-label="Mẫu CV" data-path="content.theme.template" className="@container">
      <div className="grid gap-3 @md:grid-cols-2 @2xl:grid-cols-3">
        {TEMPLATES.map((template) => {
          const { name: title, use } = TEMPLATE_INFO[template];
          return (
            <label
              key={template}
              className={cx(
                "relative flex gap-3 rounded-xl border bg-surface p-2 @2xl:flex-col",
                "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand",
                template === value ? "border-brand ring-1 ring-brand" : "border-line hover:border-line-strong",
              )}
            >
              <input
                type="radio"
                name={name}
                value={template}
                checked={template === value}
                onChange={() => store.edit("content", (content: CvContent) => withTemplate(content, template))}
                aria-describedby={`${name}-${template}`}
                className="sr-only"
              />
              <div aria-hidden className="aspect-[210/297] w-24 shrink-0 overflow-hidden rounded-md border border-line @2xl:w-full">
                <Thumbnail input={input} profile={profile} template={template} />
              </div>
              <div className="min-w-0 py-1 @2xl:px-1">
                <p className="font-semibold">
                  {title}
                  {template === value && <span className="ml-2 text-sm font-semibold text-brand">Đang dùng</span>}
                </p>
                <p id={`${name}-${template}`} className="text-sm text-muted">
                  {use}
                </p>
              </div>
            </label>
          );
        })}
      </div>
    </div>
  );
}

const Thumbnail = memo(function Thumbnail({ input, profile, template }: {
  input: CvInput;
  profile: Profile;
  template: TemplateId;
}) {
  // Cùng hàm với lúc chọn mẫu, nên hình hai cột cũng tự có nội dung ở cột phụ.
  const content = useMemo(() => withTemplate(input.content, template), [input.content, template]);
  return (
    <A4Sheet
      profile={profile}
      content={content}
      lang={input.lang}
      title={`Hình thu nhỏ mẫu ${TEMPLATE_INFO[template].name}`}
      interactive={false}
    />
  );
});
