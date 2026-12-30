import { type ErrorComponentProps, Link, Outlet, useRouter } from "@tanstack/react-router";
import { buttonClass } from "../ui";
import { LoadError, usePageTitle } from "./page";
import { SessionExpired } from "./SessionExpired";

/** Khung của mọi trang cần đăng nhập, kể cả trang soạn CV. */
export function SignedInLayout() {
  return (
    <>
      <Outlet />
      <SessionExpired />
    </>
  );
}

/** Lỗi khi mở trang, thường gặp nhất là máy chủ đã tắt trong lúc trang còn mở. */
export function RouteError({ error }: ErrorComponentProps) {
  const router = useRouter();
  usePageTitle("Không mở được trang");
  return (
    <main className="mx-auto max-w-lg px-4 py-16">
      <h1 className="mb-4 text-center text-2xl font-bold">Không mở được trang</h1>
      <LoadError error={error} onRetry={() => void router.invalidate()} />
    </main>
  );
}

export function NotFound() {
  usePageTitle("Không có trang này");
  return (
    <main className="mx-auto max-w-lg px-4 py-16 text-center">
      <h1 className="text-2xl font-bold">Không có trang này</h1>
      <p className="mt-2 text-muted">Địa chỉ bị gõ sai hoặc trang đã được đổi chỗ.</p>
      <Link to="/" className={buttonClass("primary", "md", "mt-5")}>
        Về danh sách CV
      </Link>
    </main>
  );
}
