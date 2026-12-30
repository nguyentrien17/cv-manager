import { useState } from "react";
import type { CvContent, CvRecord, Section } from "../../../cv/schema";
import { useCvs } from "../../queries";
import { Button, Field, Modal, Select } from "../../ui";
import { copyPicked } from "../model/copy";
import { useStore } from "../state";
import { toastWithUndo } from "../toasts";

/** Chọn mục hoặc từng công việc, dự án, trường ở một CV khác để chép sang CV đang mở. */
export function CopyDialog({ cvId, open, onOpenChange }: {
  cvId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const store = useStore();
  const { data: cvs = [] } = useCvs();
  const others = cvs.filter((cv) => cv.id !== cvId && cv.deletedAt === null);
  const [sourceId, setSourceId] = useState("");
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const source = others.find((cv) => cv.id === sourceId) ?? others[0];

  const close = () => {
    onOpenChange(false);
    setPicked(new Set());
  };
  const toggle = (id: string, inside: string[] = []) => {
    const next = new Set(picked);
    if (!next.delete(id)) next.add(id);
    // Chọn cả mục thì bỏ các lựa chọn lẻ bên trong, để không chép hai lần.
    for (const child of inside) next.delete(child);
    setPicked(next);
  };
  const copy = () => {
    if (!source) return;
    const count = picked.size;
    store.edit("content", (content: CvContent) => copyPicked(content, source.content, picked));
    close();
    toastWithUndo(store, `Đã chép ${count} phần từ “${source.title}”`);
  };

  return (
    <Modal
      open={open}
      onOpenChange={(next) => (next ? onOpenChange(true) : close())}
      title="Chép từ CV khác"
      description="Chọn cả mục thì thêm vào cuối CV. Chọn lẻ từng phần thì thêm vào mục cùng tên."
      footer={
        <>
          <Button onClick={close}>Huỷ</Button>
          <Button variant="primary" disabled={picked.size === 0} onClick={copy}>
            {picked.size > 0 ? `Chép ${picked.size} phần` : "Chép"}
          </Button>
        </>
      }
    >
      {source ? (
        <div className="space-y-4">
          <Field label="Chép từ">
            {(control) => (
              <Select
                {...control}
                value={source.id}
                onChange={(event) => {
                  setSourceId(event.target.value);
                  setPicked(new Set());
                }}
              >
                {others.map((cv) => (
                  <option key={cv.id} value={cv.id}>
                    {cv.title}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <SourceTree source={source} picked={picked} onToggle={toggle} />
        </div>
      ) : (
        <p className="py-4 text-center text-muted">Bạn chưa có CV nào khác để chép.</p>
      )}
    </Modal>
  );
}

const childrenOf = (section: Section) => (section.kind === "entries" ? section.entries : []);

function SourceTree({ source, picked, onToggle }: {
  source: CvRecord;
  picked: ReadonlySet<string>;
  onToggle: (id: string, inside?: string[]) => void;
}) {
  if (source.content.sections.length === 0) return <p className="text-muted">CV này chưa có mục nào.</p>;
  return (
    <ul className="space-y-1">
      {source.content.sections.map((section) => {
        const whole = picked.has(section.id);
        const entries = childrenOf(section);
        return (
          <li key={section.id}>
            <Choice
              checked={whole}
              onChange={() => onToggle(section.id, entries.map((entry) => entry.id))}
              className="font-semibold"
            >
              {section.title.trim() || "Mục chưa đặt tên"}
            </Choice>
            {entries.length > 0 && (
              <ul className="ml-7">
                {entries.map((entry) => (
                  <li key={entry.id}>
                    <Choice
                      checked={whole || picked.has(entry.id)}
                      disabled={whole}
                      onChange={() => onToggle(entry.id)}
                    >
                      {entry.title.trim() || "Chưa có tên"}
                      {entry.subtitle.trim() && <span className="text-muted"> · {entry.subtitle}</span>}
                    </Choice>
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Choice({ checked, disabled, onChange, className, children }: {
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label
      className={`flex min-h-9 cursor-pointer items-start gap-2.5 rounded-lg px-1.5 py-1.5 hover:bg-ink/4 has-disabled:cursor-default pointer-coarse:min-h-11 pointer-coarse:py-2.5 ${className ?? ""}`}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        className="mt-1 size-4 shrink-0 accent-brand"
      />
      <span className="min-w-0">{children}</span>
    </label>
  );
}
