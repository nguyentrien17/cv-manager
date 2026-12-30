import type { CvContent, Lang, Profile } from "../../../cv/schema";
import { CvDocument } from "../../../cv/render/CvDocument";
import { api } from "../../api";
import { DocFrame } from "../../preview/DocFrame";

/** Bản A4 đúng như tệp sẽ nộp: đủ thông tin cá nhân, kể cả phần chỉ có trong PDF. */
export function A4Sheet({ profile, content, lang, title, maxScale, interactive, onReady, children }: {
  profile: Profile;
  content: CvContent;
  lang: Lang;
  title: string;
  maxScale?: number;
  interactive?: boolean;
  onReady?: (doc: Document) => void;
  /** Lớp phủ vẽ trên trang, ví dụ vạch hết trang. */
  children?: React.ReactNode;
}) {
  return (
    <DocFrame
      css="a4"
      font={content.theme.font}
      title={title}
      maxScale={maxScale}
      interactive={interactive}
      onReady={onReady}
    >
      <CvDocument
        profile={profile}
        content={content}
        lang={lang}
        surface="pdf"
        photoUrl={profile.photoId ? api.photoUrl(profile.photoId) : null}
      />
      {children}
    </DocFrame>
  );
}
