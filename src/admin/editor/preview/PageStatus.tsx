import { CircleCheck, FoldVertical, TriangleAlert } from "lucide-react";
import { useState } from "react";
import type { Theme } from "../../../cv/schema";
import { findOnePageFit } from "../../../cv/render/measure";
import { Button } from "../../ui";
import { type Advice, shortenAdvice } from "../model/advice";
import { describeFit } from "../model/pages";
import { DENSITY_LABEL } from "../design/labels";
import { useEditor, useStore } from "../state";
import { toastWithUndo } from "../toasts";
import { articleOf, type Fit } from "./usePageFit";

/** Dòng cho biết CV dài mấy trang và cách đưa về một trang. */
export function PageStatus({ doc, fit }: { doc: Document | null; fit: Fit | null }) {
  const store = useStore();
  const [advice, setAdvice] = useState<Advice[] | null>(null);
  if (!fit) return <p className="flex min-h-8 items-center text-sm text-muted">Đang đo số trang…</p>;

  const { fits, text } = describeFit(fit);
  const shrink = () => {
    const article = articleOf(doc);
    if (!article) return;
    const { theme } = store.input.content;
    const smaller = findOnePageFit(article, theme);
    if (!smaller) {
      setAdvice(shortenAdvice(store.input.content));
      return;
    }
    setAdvice(null);
    store.edit<Theme>("content.theme", (current) => ({ ...current, ...smaller }));
    toastWithUndo(
      store,
      "Đã thu gọn cho vừa 1 trang",
      `Cỡ chữ ${Math.round(smaller.scale * 100)}%, giãn cách ${DENSITY_LABEL[smaller.density].toLowerCase()}.`,
    );
  };

  return (
    <div role="status">
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p className={`flex items-center gap-1.5 text-sm font-semibold ${fits ? "text-ok" : "text-warn"}`}>
          {fits ? (
            <CircleCheck aria-hidden className="size-4 shrink-0" />
          ) : (
            <TriangleAlert aria-hidden className="size-4 shrink-0" />
          )}
          {text}
        </p>
        {!fits && (
          <Button size="sm" icon={FoldVertical} onClick={shrink}>
            Thu gọn cho vừa 1 trang
          </Button>
        )}
      </div>
      {!fits && advice && <ShortenAdvice advice={advice} />}
    </div>
  );
}

function ShortenAdvice({ advice }: { advice: Advice[] }) {
  const store = useStore();
  const sections = useEditor((state) => state.history.present.content.sections);
  return (
    <div className="mt-1.5 rounded-lg bg-warn-soft px-3 py-2 text-sm">
      <p>Thu chữ nhỏ thêm nữa sẽ khó đọc khi in. Hãy bớt nội dung ở mục dài nhất trước:</p>
      <ul className="mt-1 space-y-1">
        {advice.map((item) => {
          const index = sections.findIndex((section) => section.id === item.sectionId);
          if (index === -1) return null;
          return (
            <li key={item.sectionId}>
              <button
                type="button"
                className="font-semibold underline underline-offset-2 pointer-coarse:min-h-11"
                onClick={() =>
                  store.reveal({ tab: "content", cards: [item.sectionId], field: `content.sections.${index}` }, true)
                }
              >
                {item.title}
              </button>
              : {item.text}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
