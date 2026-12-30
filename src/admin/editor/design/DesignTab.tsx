import { Link } from "@tanstack/react-router";
import { type ReactNode, useDeferredValue, useId } from "react";
import { FONT_INFO } from "../../../cv/fonts";
import { type ContactField, DENSITIES, FONTS, isTwoColumn, type Profile, type Section, type Theme } from "../../../cv/schema";
import { prettyUrl } from "../../../cv/text";
import { Segmented, Switch } from "../../ui";
import { useEditor, useStore } from "../state";
import { AccentPicker } from "./AccentPicker";
import { CONTACT_LABEL, DENSITY_LABEL } from "./labels";
import { TemplatePicker } from "./TemplatePicker";

const profileLink = (text: string) => (
  <Link to="/profile" className="font-semibold text-brand underline underline-offset-2">
    {text}
  </Link>
);

export function DesignTab({ profile }: { profile: Profile }) {
  const store = useStore();
  const input = useEditor((state) => state.history.present);
  const { theme, sections, show } = input.content;
  // Mỗi hình mẫu là một bản CV thật; vẽ sau để thanh trượt và nút bấm phản hồi ngay.
  const shown = useDeferredValue(input);

  return (
    <div className="space-y-7">
      <Group title="Mẫu">
        <TemplatePicker value={theme.template} input={shown} profile={profile} />
      </Group>
      {isTwoColumn(theme.template) && (
        <Group title="Mục nào ở cột nào">
          <ColumnChoices sections={sections} />
        </Group>
      )}
      <Group title="Màu nhấn">
        {theme.template === "harvard" ? (
          <p className="text-muted">
            Mẫu Harvard luôn in đen trắng nên không dùng màu nhấn. Màu bạn đã chọn vẫn được giữ cho các mẫu khác.
          </p>
        ) : (
          <AccentPicker value={theme.accent} />
        )}
      </Group>
      <Group title="Chữ và khoảng cách">
        <div className="space-y-4">
          <Segmented
            legend="Phông chữ"
            value={theme.font}
            onChange={(font) => store.set("content.theme.font", font)}
            options={FONTS.map((font) => ({ value: font, label: FONT_INFO[font].label }))}
          />
          <SizeSlider scale={theme.scale} />
          <Segmented
            legend="Giãn cách"
            value={theme.density}
            onChange={(density) => store.set("content.theme.density", density)}
            options={DENSITIES.map((density) => ({ value: density, label: DENSITY_LABEL[density] }))}
          />
        </div>
      </Group>
      <Group title="Thông tin cá nhân hiện trên CV này">
        <p className="mb-1 text-sm text-muted">Nội dung sửa ở {profileLink("Thông tin cá nhân")}, dùng chung cho mọi CV.</p>
        <PersonalSwitches profile={profile} show={show} template={theme.template} />
      </Group>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="mb-2.5 font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}

function SizeSlider({ scale }: { scale: Theme["scale"] }) {
  const store = useStore();
  const id = useId();
  const percent = Math.round(scale * 100);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-semibold">
          Cỡ chữ
        </label>
        <output htmlFor={id} className="text-sm text-muted">
          {percent}%
        </output>
      </div>
      <input
        id={id}
        data-path="content.theme.scale"
        type="range"
        min={85}
        max={115}
        step={1}
        value={percent}
        aria-valuetext={`${percent}%`}
        onChange={(event) => store.set("content.theme.scale", Number(event.target.value) / 100, true)}
        className="h-8 w-full cursor-pointer accent-brand pointer-coarse:h-11"
      />
    </div>
  );
}

const CONTACT_ORDER: ContactField[] = ["photo", "phone", "email", "links", "address", "dob"];

function PersonalSwitches({ profile, show, template }: {
  profile: Profile;
  show: Record<ContactField, boolean>;
  template: Theme["template"];
}) {
  const store = useStore();
  const values: Record<ContactField, string> = {
    photo: profile.photoId ? "Ảnh đã tải lên" : "",
    phone: profile.phone,
    email: profile.email,
    links: profile.links
      .filter((link) => link.url)
      .map((link) => prettyUrl(link.url))
      .join(", "),
    address: profile.addressVi || profile.addressEn,
    dob: profile.dob,
  };
  const noteOf = (field: ContactField): ReactNode => {
    if (!values[field]) return <>Chưa có. {profileLink("Nhập ở Thông tin cá nhân")}</>;
    if (field === "photo" && template === "harvard") return "Mẫu Harvard không in ảnh.";
    if (field !== "links" && profile.pdfOnly.includes(field))
      return (
        <>
          {values[field]}. Chỉ in trong PDF, không hiện ở trang công khai. {profileLink("Đổi")}
        </>
      );
    return values[field];
  };
  return (
    <div className="divide-y divide-line rounded-xl border border-line bg-surface px-4">
      {CONTACT_ORDER.map((field) => (
        <Switch
          key={field}
          label={CONTACT_LABEL[field]}
          hint={noteOf(field)}
          checked={show[field]}
          onChange={(checked) => store.set(`content.show.${field}`, checked)}
        />
      ))}
    </div>
  );
}

function ColumnChoices({ sections }: { sections: Section[] }) {
  const store = useStore();
  if (sections.length === 0) return <p className="text-muted">CV chưa có mục nào để chia cột.</p>;
  return (
    <ul className="@container divide-y divide-line rounded-xl border border-line bg-surface px-4">
      {sections.map((section, index) => {
        const name = section.title.trim() || "Mục chưa đặt tên";
        return (
          <li
            key={section.id}
            data-path={`content.sections.${index}.area`}
            className="grid items-center gap-x-4 gap-y-1.5 py-2.5 @sm:grid-cols-[minmax(0,1fr)_14rem]"
          >
            <span className="min-w-0 truncate font-medium">
              {name}
              {!section.visible && <span className="font-normal text-muted"> (đang ẩn)</span>}
            </span>
            <Segmented
              legend={`Cột của mục ${name}`}
              hideLegend
              value={section.area}
              onChange={(area) => store.set(`content.sections.${index}.area`, area)}
              options={[
                { value: "main", label: "Cột chính" },
                { value: "side", label: "Cột phụ" },
              ]}
            />
          </li>
        );
      })}
    </ul>
  );
}
