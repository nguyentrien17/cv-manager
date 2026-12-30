import { useQuery } from "@tanstack/react-query";
import { Navigate, useSearch } from "@tanstack/react-router";
import { RotateCcw } from "lucide-react";
import type { ReactNode } from "react";
import { MIN_PASSWORD_LENGTH } from "../../shared/api";
import { errorMessage } from "../api";
import { sessionQuery } from "../queries";
import { LoginForm } from "../shell/LoginForm";
import { usePageTitle } from "../shell/page";
import { Button, Spinner } from "../ui";

export function LoginPage() {
  const { next } = useSearch({ from: "/login" });
  // Đặt mật khẩu xong ở cửa sổ khác rồi quay lại thẻ này thì trạng thái tự được hỏi lại.
  const session = useQuery(sessionQuery);
  usePageTitle("Đăng nhập");

  if (session.data?.authenticated) return <Navigate to={next ?? "/"} replace />;
  if (session.isPending) return <Spinner />;

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-sm rounded-xl border border-line bg-surface p-5 sm:p-7">
        <p className="font-bold text-brand">Quản lý CV</p>
        {session.data?.passwordSet === false ? (
          <PasswordNotSet checking={session.isFetching} onCheck={() => void session.refetch()} />
        ) : (
          <>
            <h1 className="mt-1 mb-5 text-2xl font-bold">Đăng nhập</h1>
            {session.isError && (
              <p role="alert" className="mb-4 rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn">
                {errorMessage(session.error)}{" "}
                <button type="button" className="font-semibold underline" onClick={() => void session.refetch()}>
                  Thử lại
                </button>
              </p>
            )}
            <LoginForm onSuccess={() => undefined} />
          </>
        )}
      </div>
    </main>
  );
}

function PasswordNotSet({ checking, onCheck }: { checking: boolean; onCheck: () => void }) {
  return (
    <>
      <h1 className="mt-1 text-2xl font-bold">Chưa đặt mật khẩu</h1>
      <p className="mt-2 text-muted">
        Mật khẩu được đặt một lần ngay trên máy chạy ứng dụng, không đặt qua trang web, để không ai khác đặt trước bạn.
      </p>
      <ol className="mt-4 list-decimal space-y-2 pl-5">
        <li>
          Mở tệp <Code>start.bat</Code> trong thư mục ứng dụng, hoặc chạy lệnh <Code>npm run password</Code>.
        </li>
        <li>Nhập mật khẩu từ {MIN_PASSWORD_LENGTH} ký tự trở lên trong cửa sổ đó.</li>
        <li>Quay lại đây và bấm nút bên dưới.</li>
      </ol>
      <Button variant="primary" className="mt-5 w-full" icon={RotateCcw} loading={checking} onClick={onCheck}>
        Đã đặt xong, kiểm tra lại
      </Button>
    </>
  );
}

function Code({ children }: { children: ReactNode }) {
  return <code className="rounded bg-ink/7 px-1.5 py-0.5 text-sm whitespace-nowrap">{children}</code>;
}
