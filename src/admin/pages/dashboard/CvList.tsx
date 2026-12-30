import { Link } from "@tanstack/react-router";
import { Plus, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { type CvRecord, EMPTY_PROFILE } from "../../../cv/schema";
import { useProfile, useSettings } from "../../queries";
import { useNow } from "../../shell/time";
import { Button, buttonClass, Field, Segmented, TextInput } from "../../ui";
import { CvRow } from "./CvRow";
import { filterCvs, groupCvs, keepOrder, missingLang, type StatusFilter } from "./groups";

/** Ít CV hơn mức này thì nhìn một lượt là thấy hết, ô tìm kiếm chỉ thêm rối. */
const SEARCH_FROM = 9;

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "Tất cả" },
  { value: "published", label: "Công khai" },
  { value: "draft", label: "Bản nháp" },
];

/** `cvs` là các CV đang dùng, `trashed` là số CV trong thùng rác. */
export function CvList({ cvs, trashed, onCreate }: { cvs: CvRecord[]; trashed: number; onCreate: () => void }) {
  const profile = useProfile().data;
  const settings = useSettings().data;
  const now = useNow();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");

  const groups = groupCvs(cvs);
  const [openedWith] = useState(() => groups.flatMap((group) => group.cvs.map((cv) => cv.id)));
  // Tính trên mọi CV chứ không trên phần đang lọc: bản dịch bị lọc mất không có nghĩa là chưa có.
  const missing = new Map(groups.flatMap((group) => group.cvs.map((cv) => [cv.id, missingLang(group)])));
  const searchable = cvs.length >= SEARCH_FROM;
  const shown = searchable ? groupCvs(filterCvs(cvs, query, status)) : groups;

  return (
    <>
      {cvs.length > 0 && profile?.fullName === EMPTY_PROFILE.fullName && (
        <p className="mb-4 rounded-xl bg-warn-soft px-4 py-3 text-warn">
          Mọi CV đang in tên “{EMPTY_PROFILE.fullName}”.{" "}
          <Link to="/profile" className="font-semibold underline">
            Điền thông tin cá nhân
          </Link>
        </p>
      )}

      {searchable && (
        <div role="search" className="mb-4 grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_20rem]">
          <Field label="Tìm CV" hideLabel>
            {(control) => (
              <div className="relative">
                <Search aria-hidden className="pointer-events-none absolute inset-y-0 left-3 my-auto size-4 text-muted" />
                <TextInput
                  {...control}
                  type="search"
                  placeholder="Tìm theo tên hoặc vị trí"
                  className="pl-9"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>
            )}
          </Field>
          <Segmented legend="Lọc theo trạng thái" hideLegend value={status} options={STATUS_OPTIONS} onChange={setStatus} />
        </div>
      )}

      {cvs.length === 0 && <NoCvYet onCreate={onCreate} />}

      <ul className="space-y-3">
        {keepOrder(shown, openedWith).map((group) => (
          <li key={group.key} className="rounded-xl border border-line bg-surface">
            <ul
              aria-label={group.cvs.length > 1 ? `${group.cvs[0].title}: ${group.cvs.length} bản ngôn ngữ` : undefined}
              className="divide-y divide-line"
            >
              {group.cvs.map((cv) => (
                <CvRow
                  key={cv.id}
                  cv={cv}
                  translateTo={missing.get(cv.id) ?? null}
                  profile={profile}
                  settings={settings}
                  now={now}
                />
              ))}
            </ul>
          </li>
        ))}
      </ul>

      <div aria-live="polite">
        {cvs.length > 0 && shown.length === 0 && (
          <div className="rounded-xl border border-line bg-surface p-6 text-center">
            <p>Không có CV nào khớp với điều kiện đang lọc.</p>
            <Button
              className="mt-3"
              onClick={() => {
                setQuery("");
                setStatus("all");
              }}
            >
              Xem tất cả
            </Button>
          </div>
        )}
      </div>

      {trashed > 0 && (
        <Link to="/" hash="thung-rac" className={buttonClass("ghost", "sm", "mt-4 -ml-3 text-muted")}>
          <Trash2 aria-hidden className="size-4" />
          Thùng rác ({trashed})
        </Link>
      )}
    </>
  );
}

function NoCvYet({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-5 py-10 text-center">
      <h2 className="text-lg font-bold">Chưa có CV nào</h2>
      <p className="mx-auto mt-2 max-w-md text-muted">
        Tạo một CV cho mỗi loại công việc bạn muốn ứng tuyển. Họ tên, ảnh và liên hệ chỉ cần điền một lần ở{" "}
        <Link to="/profile" className="font-semibold text-brand underline">
          Thông tin cá nhân
        </Link>
        .
      </p>
      <Button variant="primary" icon={Plus} className="mt-5" onClick={onCreate}>
        Tạo CV đầu tiên
      </Button>
      <p className="mt-4 text-sm text-muted">
        Đã có tệp sao lưu?{" "}
        <Link to="/settings" hash="sao-luu" className="font-semibold text-brand underline">
          Khôi phục trong Cài đặt
        </Link>
      </p>
    </div>
  );
}
