import type { CvInput } from "../../../cv/schema";
import { slugify } from "../../../cv/text";
import { publicPath } from "../../pages/dashboard/publicLink";
import { useCvs } from "../../queries";
import { TextField } from "../fields";
import { slugProblem } from "../model/validate";
import { useStore } from "../state";

const LINK_BUTTON = "font-semibold text-brand underline underline-offset-2 pointer-coarse:min-h-11";

/** Địa chỉ công khai: gõ có dấu, có cách cũng được, rời ô thì tự đổi về dạng dùng được. */
export function SlugField({ cvId, value, saved }: { cvId: string; value: string; saved: CvInput }) {
  const store = useStore();
  const { data: cvs = [] } = useCvs();
  const clean = slugify(value);
  const problem = slugProblem(clean, cvId, cvs);
  const breaksLinks = saved.status === "published" && clean !== saved.slug;
  const fromTitle = slugify(store.input.title);

  return (
    <div>
      <TextField
        path="slug"
        label="Địa chỉ"
        value={value}
        problem={problem ?? undefined}
        finish={(text) => slugify(text) || text}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        hint={
          <>
            {value === clean ? "Trang nằm ở " : "Sẽ thành "}
            <span className="font-semibold break-all">{publicPath(clean)}</span>
          </>
        }
      />
      {breaksLinks && (
        <p role="status" className="mt-2 rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn">
          Đổi địa chỉ thì liên kết đã gửi cho nhà tuyển dụng (<span className="break-all">{publicPath(saved.slug)}</span>)
          sẽ không mở được nữa.{" "}
          <button type="button" className={LINK_BUTTON} onClick={() => store.set("slug", saved.slug)}>
            Giữ địa chỉ cũ
          </button>
        </p>
      )}
      {!breaksLinks && fromTitle !== clean && slugProblem(fromTitle, cvId, cvs) === null && saved.status === "draft" && (
        <button type="button" className={`mt-1 text-sm ${LINK_BUTTON}`} onClick={() => store.set("slug", fromTitle)}>
          Lấy theo tên CV: {fromTitle}
        </button>
      )}
    </div>
  );
}
