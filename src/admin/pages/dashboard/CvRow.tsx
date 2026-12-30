import { Link } from "@tanstack/react-router";
import {
  Copy,
  Download,
  Ellipsis,
  ExternalLink,
  Globe,
  Languages,
  Link2,
  Lock,
  Pencil,
  Trash2,
} from "lucide-react";
import type { CvRecord, Lang, Profile } from "../../../cv/schema";
import type { SettingsInfo } from "../../../shared/api";
import { exactTime, relativeTime } from "../../shell/time";
import { Badge, Button, buttonClass, IconButton, Menu, MenuItem, MenuSeparator } from "../../ui";
import { CvThumbnail } from "./CvThumbnail";
import { LANG_LABEL, LANG_NAME } from "./groups";
import { publicPath } from "./publicLink";
import { useCvActions } from "./useCvActions";

export function CvRow({
  cv,
  translateTo,
  profile,
  settings,
  now,
}: {
  cv: CvRecord;
  /** Ngôn ngữ còn thiếu trong nhóm; null thì không mời tạo bản dịch. */
  translateTo: Lang | null;
  profile: Profile | undefined;
  settings: SettingsInfo | undefined;
  now: number;
}) {
  const actions = useCvActions(cv, profile, settings);
  const isPublic = cv.status === "published";
  const editor = { to: "/cv/$id", params: { id: cv.id } } as const;

  return (
    <li className="@container">
      <div className="grid grid-cols-[4.75rem_minmax(0,1fr)] gap-x-4 gap-y-3 p-4 @2xl:grid-cols-[5.25rem_minmax(0,1fr)_auto] @2xl:items-center @2xl:gap-x-5">
        <Link {...editor} tabIndex={-1} aria-hidden className="self-start @md:row-span-2 @2xl:row-span-1">
          <CvThumbnail cv={cv} profile={profile} />
        </Link>

        <div className="min-w-0">
          <h2 className="text-base leading-snug font-bold">
            {/* Nút Sửa ngay bên cạnh mở cùng trang, nên tên CV không chiếm thêm một lần bấm Tab. */}
            <Link {...editor} tabIndex={-1} className="hover:text-brand hover:underline">
              {cv.title}
            </Link>
          </h2>
          <p className="text-muted">{cv.content.headline || "Chưa ghi vị trí ứng tuyển"}</p>
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm text-muted">
            <Badge tone="brand">{LANG_LABEL[cv.lang]}</Badge>
            <StatusBadge status={cv.status} />
            {isPublic && settings?.defaultCvId === cv.id && <Badge tone="neutral">CV mặc định</Badge>}
            <time dateTime={new Date(cv.updatedAt).toISOString()} title={exactTime(cv.updatedAt)}>
              Sửa {relativeTime(cv.updatedAt, now)}
            </time>
          </div>
        </div>

        <div className="col-span-2 flex items-center gap-2 @md:col-span-1">
          <Link {...editor} className={buttonClass("primary", "md", "flex-1 @md:flex-none")}>
            <Pencil aria-hidden className="size-4" />
            Sửa <span className="sr-only">{cv.title}</span>
          </Link>
          <Button
            icon={Download}
            className="flex-1 @md:flex-none"
            loading={actions.download.isPending}
            onClick={() => actions.download.mutate()}
          >
            Tải PDF <span className="sr-only">{cv.title}</span>
          </Button>
          <Menu trigger={<IconButton label={`Thao tác khác với ${cv.title}`} icon={Ellipsis} disabled={actions.busy} />}>
            <MenuItem
              icon={ExternalLink}
              hint={isPublic ? undefined : "Bản nháp, chỉ bạn xem được"}
              onSelect={() => window.open(publicPath(cv.slug), "_blank", "noopener")}
            >
              Xem trang công khai
            </MenuItem>
            <MenuItem icon={Link2} onSelect={actions.copyLink}>
              Sao chép liên kết
            </MenuItem>
            {isPublic ? (
              <MenuItem icon={Lock} onSelect={actions.unpublish}>
                Ngừng công khai…
              </MenuItem>
            ) : (
              <MenuItem icon={Globe} onSelect={actions.publish}>
                Công khai CV…
              </MenuItem>
            )}
            <MenuSeparator />
            <MenuItem icon={Copy} onSelect={actions.duplicate}>
              Nhân bản
            </MenuItem>
            {translateTo && (
              <MenuItem
                icon={Languages}
                hint="Chép nguyên văn, cần dịch lại"
                onSelect={() => actions.translate(translateTo)}
              >
                Tạo bản {LANG_NAME[translateTo]}
              </MenuItem>
            )}
            <MenuSeparator />
            <MenuItem icon={Trash2} tone="danger" onSelect={actions.trash}>
              Đưa vào thùng rác
            </MenuItem>
            {/* Màn hình cảm ứng không có chú thích khi rê chuột, nên giờ chính xác nằm cả ở đây. */}
            <p className="px-2.5 pt-1.5 pb-1 text-sm text-muted">Sửa lúc {exactTime(cv.updatedAt)}</p>
          </Menu>
        </div>
      </div>
    </li>
  );
}

function StatusBadge({ status }: { status: CvRecord["status"] }) {
  const Icon = status === "published" ? Globe : Lock;
  return (
    <Badge tone={status === "published" ? "ok" : "neutral"}>
      <Icon aria-hidden className="mr-1 size-3" />
      {status === "published" ? "Công khai" : "Bản nháp"}
    </Badge>
  );
}
