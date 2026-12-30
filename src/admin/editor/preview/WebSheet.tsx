import type { CvInput, Profile } from "../../../cv/schema";
import { publicTranslations } from "../../../cv/publish";
import { CvWebPage } from "../../../cv/render/CvWebPage";
import { photoVisible } from "../../../cv/text";
import { api } from "../../api";
import { publicPath } from "../../pages/dashboard/publicLink";
import { DocFrame } from "../../preview/DocFrame";
import { useCvs } from "../../queries";

/** Trang công khai thu nhỏ đúng bề rộng thiết bị, đã bỏ thông tin chỉ dành cho PDF. */
export function WebSheet({ cvId, input, savedAt, profile, width, onReady }: {
  cvId: string;
  input: CvInput;
  savedAt: number;
  profile: Profile;
  width: number;
  onReady: (doc: Document) => void;
}) {
  const { data: cvs = [] } = useCvs();
  const current = { ...input, id: cvId, version: 0, createdAt: savedAt, updatedAt: savedAt, deletedAt: null };
  const path = publicPath(input.slug);
  return (
    <DocFrame
      css="web"
      font={input.content.theme.font}
      title={`Bản xem trước trang công khai, rộng ${width}px`}
      docWidth={width}
      minHeight={width < 600 ? 760 : 900}
      onReady={onReady}
    >
      <CvWebPage
        profile={profile}
        content={input.content}
        lang={input.lang}
        photoUrl={profile.photoId && photoVisible(profile, input.content, "web") ? api.photoUrl(profile.photoId) : null}
        updatedAt={savedAt}
        links={{
          pdfHref: `${path}/pdf`,
          languages: publicTranslations(
            cvs.filter((cv) => cv.id !== cvId),
            current,
          ).map(({ lang, cv }) => ({ lang, href: publicPath(cv.slug), current: cv === current })),
        }}
      />
    </DocFrame>
  );
}
