import { FileArchive } from "lucide-react";
import { toast } from "sonner";
import { isPublic } from "../../cv/publish";
import type { SettingsInfo } from "../../shared/api";
import { api } from "../api";
import { useCvs, useSettings } from "../queries";
import { useAction } from "../shell/actions";
import { FormPanel, FormSection, LoadError, PageHeading } from "../shell/page";
import { Button, Spinner } from "../ui";
import { BackupSection } from "./settings/BackupSection";
import { PasswordSection } from "./settings/PasswordSection";
import { PublicSection } from "./settings/PublicSection";

export function SettingsPage() {
  const settings = useSettings();
  const cvs = useCvs();
  const failed = [settings, cvs].find((query) => query.isError && !query.data);
  return (
    <>
      <PageHeading title="Cài đặt" />
      {failed ? (
        <LoadError error={failed.error} onRetry={() => void failed.refetch()} />
      ) : !settings.data || !cvs.data ? (
        <Spinner />
      ) : (
        <FormPanel>
          <PublicSection settings={settings.data} cvs={cvs.data} />
          <ExportSection publicCount={cvs.data.filter(isPublic).length} />
          <BackupSection cvs={cvs.data} />
          <PasswordSection />
          <SystemSection settings={settings.data} />
        </FormPanel>
      )}
    </>
  );
}

function ExportSection({ publicCount }: { publicCount: number }) {
  const exportSite = useAction(async () => {
    toast.success(`Đã tải ${await api.downloadSite()}`, {
      description: "Giải nén rồi tải thư mục đó lên dịch vụ lưu trữ web, theo hướng dẫn trong README.md.",
      duration: 10_000,
    });
  });
  return (
    <FormSection
      id="xuat-trang"
      title="Xuất trang tĩnh"
      description={<p>Để nhà tuyển dụng xem được CV cả khi máy này đang tắt.</p>}
    >
      <div>
        <p>
          Tạo một tệp zip gồm trang và PDF của {publicCount > 0 ? `${publicCount} CV đang công khai` : "các CV đang công khai"},
          để tải lên một dịch vụ lưu trữ web miễn phí. Các bước làm nằm trong tệp README.md của ứng dụng.
        </p>
        <p className="mt-2 text-muted">
          Trang đã tải lên không tự cập nhật: sửa CV, thông tin cá nhân hoặc ngừng công khai xong thì xuất và tải lên lại.
        </p>
        <Button
          className="mt-3"
          icon={FileArchive}
          disabled={publicCount === 0}
          loading={exportSite.isPending}
          onClick={() => exportSite.mutate()}
        >
          Xuất trang tĩnh
        </Button>
        {publicCount === 0 && <p className="mt-2 text-sm text-muted">Chưa có CV nào công khai để xuất.</p>}
      </div>
    </FormSection>
  );
}

function SystemSection({ settings }: { settings: SettingsInfo }) {
  return (
    <FormSection title="Máy đang chạy ứng dụng">
      <dl className="space-y-3">
        <div>
          <dt className="text-sm font-semibold">Trình duyệt dùng để tạo PDF</dt>
          {settings.browser.found ? (
            <dd>{settings.browser.name}</dd>
          ) : (
            <dd className="text-danger">
              Chưa tìm thấy Chrome hoặc Edge nên chưa tải được PDF. Cài một trong hai rồi khởi động lại ứng dụng.
            </dd>
          )}
        </div>
        <div>
          <dt className="text-sm font-semibold">Thư mục dữ liệu</dt>
          <dd className="break-all">
            <code className="text-sm">{settings.dataDir}</code>
          </dd>
        </div>
      </dl>
    </FormSection>
  );
}
