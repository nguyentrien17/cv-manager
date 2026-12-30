import { Link } from "@tanstack/react-router";
import type { Lang } from "../../../cv/schema";
import { api } from "../../api";
import { LANG_LABEL } from "../../pages/dashboard/groups";
import { putCv, useCvs } from "../../queries";
import { useAction } from "../../shell/actions";
import { Field, Select } from "../../ui";
import { newId } from "../model/sections";
import { toInput } from "../model/store";
import { translationOf, translationOptions } from "../model/translation";
import { useStore } from "../state";

/** Nối với bản dịch để người xem trang công khai chuyển qua lại được giữa hai ngôn ngữ. */
export function TranslationField({ cvId, lang, groupId }: { cvId: string; lang: Lang; groupId: string | null }) {
  const store = useStore();
  const { data: cvs = [] } = useCvs();
  const other = LANG_LABEL[lang === "vi" ? "en" : "vi"].replace("Tiếng", "tiếng");
  const linked = translationOf(cvs, cvId, { lang, groupId });
  const options = translationOptions(cvs, cvId, { lang, groupId });

  const link = useAction(async (id: string) => {
    const target = cvs.find((cv) => cv.id === id);
    if (!target) {
      store.set("groupId", null);
      return;
    }
    if (target.groupId) {
      store.set("groupId", target.groupId);
      return;
    }
    // Bản kia chưa thuộc nhóm nào: tạo nhóm cho nó trước, bản đang sửa vào nhóm khi bấm Lưu.
    const updated = await api.updateCv(target.id, { ...toInput(target), groupId: newId(), version: target.version });
    putCv(updated);
    store.set("groupId", updated.groupId);
  });

  return (
    <Field
      label={`Bản ${other}`}
      hint={
        linked ? (
          <>
            Khi cả hai cùng công khai, người xem chuyển ngôn ngữ được.{" "}
            <Link
              to="/cv/$id"
              params={{ id: linked.id }}
              className="font-semibold text-brand underline underline-offset-2"
            >
              Mở bản {other}
            </Link>
          </>
        ) : options.length > 0 ? (
          "Chọn CV cùng vị trí viết bằng ngôn ngữ kia."
        ) : (
          `Chưa có CV ${other} nào. Tạo bản dịch từ menu của CV này ở danh sách CV.`
        )
      }
    >
      {(control) => (
        <Select
          {...control}
          data-path="groupId"
          value={linked?.id ?? ""}
          disabled={options.length === 0}
          aria-busy={link.isPending || undefined}
          // Khoá ô trong lúc chờ sẽ làm mất tiêu điểm bàn phím, nên chỉ bỏ qua lần chọn chồng lên.
          onChange={(event) => !link.isPending && link.mutate(event.target.value)}
        >
          <option value="">Không nối</option>
          {options.map(({ cv, takenBy }) => (
            <option key={cv.id} value={cv.id} disabled={takenBy !== null}>
              {takenBy ? `${cv.title} (đang nối với ${takenBy})` : cv.title}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}
