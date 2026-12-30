import { memo, useEffect, useRef, useState } from "react";
import { CvDocument } from "../../../cv/render/CvDocument";
import type { CvRecord, Profile } from "../../../cv/schema";
import { api } from "../../api";
import { DocFrame } from "../../preview/DocFrame";

/**
 * Trang đầu của CV thu nhỏ. Mỗi hình là một iframe nạp đủ phông chữ, nên chỉ dựng khi
 * cuộn tới gần; đã dựng rồi thì giữ lại để cuộn ngược lên không phải dựng lại.
 */
export const CvThumbnail = memo(function CvThumbnail({ cv, profile }: { cv: CvRecord; profile: Profile | undefined }) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    if (!box.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        setNear(true);
        observer.disconnect();
      },
      { rootMargin: "300px" },
    );
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  // `inert`: liên kết bên trong CV thu nhỏ không nhận phím Tab và trình đọc màn hình bỏ qua.
  return (
    <div ref={box} inert className="aspect-[210/297] w-full overflow-hidden rounded-md border border-line-strong bg-white">
      {near && profile && (
        <DocFrame css="a4" font={cv.content.theme.font} title={`Hình thu nhỏ của ${cv.title}`} interactive={false}>
          <CvDocument
            profile={profile}
            content={cv.content}
            lang={cv.lang}
            surface="pdf"
            photoUrl={profile.photoId && api.photoUrl(profile.photoId)}
          />
        </DocFrame>
      )}
    </div>
  );
});
