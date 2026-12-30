import { Minimize2, ZoomIn } from "lucide-react";
import { memo, useCallback, useDeferredValue, useState } from "react";
import type { CvInput, Profile } from "../../../cv/schema";
import { A4_WIDTH } from "../../preview/DocFrame";
import { Button, Segmented } from "../../ui";
import { forwardShortcuts } from "../shortcuts";
import { A4Sheet } from "./A4Sheet";
import { PageStatus } from "./PageStatus";
import { type Fit, usePageFit } from "./usePageFit";
import { WebSheet } from "./WebSheet";

const DEVICES = [
  { value: "390", label: "Điện thoại" },
  { value: "820", label: "Máy tính bảng" },
  { value: "1280", label: "Máy tính" },
] as const;
type Device = (typeof DEVICES)[number]["value"];

/** Trên màn hình rộng cho phép phóng to hơn khổ thật một chút để dễ đọc. */
const MAX_A4_SCALE = 1.3;

type Props = {
  cvId: string;
  input: CvInput;
  savedAt: number;
  profile: Profile;
  /** Trên màn hình hẹp, khung này có thể đang nằm khuất sau khung soạn. */
  visible: boolean;
};

/** Khung xem trước bên phải. Đang khuất thì không vẽ lại theo từng phím gõ, để điện thoại yếu vẫn gõ mượt. */
export const PreviewPane = memo(
  function PreviewPane({ cvId, input, savedAt, profile }: Props) {
    // Gõ phím được ưu tiên; bản xem trước theo sau khi trình duyệt rảnh.
    const shown = useDeferredValue(input);
    const [kind, setKind] = useState<"a4" | "web">("a4");
    const [device, setDevice] = useState<Device>("390");
    const [zoom, setZoom] = useState<"fit" | "full">("fit");
    const [doc, setDoc] = useState<Document | null>(null);
    const fit = usePageFit(kind === "a4" ? doc : null, shown.content.theme);

    const onReady = useCallback((ready: Document) => {
      forwardShortcuts(ready);
      setDoc(ready);
    }, []);

    const docWidth = kind === "a4" ? A4_WIDTH : Number(device);
    return (
      <>
        <div className="z-10 space-y-2 border-b border-line bg-surface px-3 py-2 sm:px-4 [@media(min-height:560px)]:sticky [@media(min-height:560px)]:top-0 [@media(min-height:560px)]:left-0">
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <Segmented
                legend="Bản xem trước"
                hideLegend
                value={kind}
                onChange={setKind}
                options={[
                  { value: "a4", label: "Bản A4 (PDF)" },
                  { value: "web", label: "Trang công khai" },
                ]}
              />
            </div>
            <Button
              variant="ghost"
              icon={zoom === "fit" ? ZoomIn : Minimize2}
              title={zoom === "fit" ? "Xem cỡ thật" : "Thu vừa khung"}
              className="px-3 pointer-coarse:min-w-11"
              onClick={() => setZoom(zoom === "fit" ? "full" : "fit")}
            >
              <span className="max-sm:sr-only">{zoom === "fit" ? "Xem 100%" : "Vừa khung"}</span>
            </Button>
          </div>
          {kind === "a4" ? (
            <PageStatus doc={doc} fit={fit} />
          ) : (
            <Segmented
              legend="Xem ở cỡ màn hình"
              hideLegend
              value={device}
              onChange={setDevice}
              options={[...DEVICES]}
            />
          )}
        </div>
        <div className="p-3 sm:p-5" style={zoom === "full" ? { minWidth: docWidth, width: "max-content" } : undefined}>
          <div className="[&_iframe]:outline-1 [&_iframe]:-outline-offset-1 [&_iframe]:outline-line" style={zoom === "full" ? { width: docWidth } : undefined}>
            {kind === "a4" ? (
              <A4Page input={shown} profile={profile} fit={fit} maxScale={zoom === "fit" ? MAX_A4_SCALE : 1} onReady={onReady} />
            ) : (
              <WebSheet key={device} cvId={cvId} input={shown} savedAt={savedAt} profile={profile} width={docWidth} onReady={forwardShortcuts} />
            )}
          </div>
        </div>
      </>
    );
  },
  (before, after) =>
    before.visible === after.visible &&
    (!after.visible ||
      (before.input === after.input && before.savedAt === after.savedAt && before.profile === after.profile)),
);

const A4Page = memo(function A4Page({ input, profile, fit, maxScale, onReady }: {
  input: CvInput;
  profile: Profile;
  fit: Fit | null;
  maxScale: number;
  onReady: (doc: Document) => void;
}) {
  return (
    <A4Sheet
      profile={profile}
      content={input.content}
      lang={input.lang}
      title="Bản xem trước khổ A4"
      maxScale={maxScale}
      onReady={onReady}
    >
      {fit?.breaks.map((top, index) => <PageEnd key={index} page={index + 1} top={top} />)}
    </A4Sheet>
  );
});

/** Vẽ bên trong khung nên phải tự mang kiểu dáng, không dùng được lớp Tailwind. */
function PageEnd({ page, top }: { page: number; top: number }) {
  return (
    <div
      aria-hidden
      style={{ position: "absolute", left: 0, top, width: A4_WIDTH, borderTop: "2px dashed #b42318", pointerEvents: "none" }}
    >
      <span
        style={{
          position: "absolute",
          right: 0,
          top: 0,
          padding: "2px 8px",
          background: "#b42318",
          color: "#fff",
          font: "600 13px 'Be Vietnam Pro', 'Segoe UI', sans-serif",
        }}
      >
        Hết trang {page}
      </span>
    </div>
  );
}
