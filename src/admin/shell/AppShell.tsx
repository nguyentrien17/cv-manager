import { Link, Outlet, useRouter } from "@tanstack/react-router";
import { FileText, LogOut, Settings, UserRound } from "lucide-react";
import { useRef } from "react";
import { api } from "../api";
import { queryClient, sessionQuery } from "../queries";
import { Button, cx, useConfirm } from "../ui";
import { isSignedOut, useAction } from "./actions";
import { hasUnsaved, LEAVE_QUESTION } from "./unsaved";

const NAV = [
  { to: "/", label: "CV của tôi", icon: FileText },
  { to: "/profile", label: "Thông tin cá nhân", icon: UserRound },
  { to: "/settings", label: "Cài đặt", icon: Settings },
] as const;

/**
 * Chiều cao thanh điều hướng dưới đáy, để phần khác chừa chỗ. Bằng 0 khi thanh đó nằm ở đầu trang:
 * màn hình từ 640px, hoặc màn hình quá thấp (điện thoại xoay ngang, bàn phím đang mở, phóng to 400%).
 */
const TAB_BAR =
  "[--tabbar:calc(3.5rem+env(safe-area-inset-bottom))] sm:[--tabbar:0px] [@media(max-height:479px)]:[--tabbar:0px]";

/** Khi đi bằng phím Tab, ô đang chọn không bị thanh dính trên hoặc dưới che mất. */
const KEEP_FOCUS_VISIBLE =
  "[&_:is(a,button,input,select,textarea)]:scroll-mt-20 [&_:is(a,button,input,select,textarea)]:scroll-mb-[calc(var(--tabbar)+6rem)]";

export function AppShell() {
  const main = useRef<HTMLElement>(null);
  return (
    <div className={cx("flex min-h-dvh flex-col", TAB_BAR)}>
      <a
        href="#noi-dung"
        onClick={(event) => {
          // Không đổi địa chỉ trang: dấu # đang được dùng để mở Thùng rác.
          event.preventDefault();
          main.current?.focus();
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-40 focus:rounded-lg focus:bg-brand focus:px-4 focus:py-2 focus:font-semibold focus:text-white"
      >
        Bỏ qua phần điều hướng
      </a>
      <header className="border-b border-line bg-surface sm:[@media(min-height:600px)]:sticky sm:[@media(min-height:600px)]:top-0 sm:[@media(min-height:600px)]:z-30">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 sm:min-h-14 md:gap-x-6 pr-[max(0.5rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))] sm:pr-[max(1rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))]">
          <p className="py-3 font-bold">Quản lý CV</p>
          <Navigation />
          <LogoutButton />
        </div>
      </header>
      <main
        id="noi-dung"
        ref={main}
        tabIndex={-1}
        className={cx(
          "mx-auto w-full max-w-6xl flex-1 pt-5 pr-[max(1rem,env(safe-area-inset-right))] pb-[calc(var(--tabbar)+1.5rem)] pl-[max(1rem,env(safe-area-inset-left))] outline-none sm:pt-7 sm:pr-[max(1.5rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))]",
          KEEP_FOCUS_VISIBLE,
        )}
      >
        <Outlet />
      </main>
    </div>
  );
}

/** Một danh sách duy nhất: nằm trong thanh đầu trang, hoặc gắn sát đáy trên điện thoại. */
function Navigation() {
  return (
    <nav
      aria-label="Trang quản trị"
      className={cx(
        "fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]",
        "[@media(max-height:479px)]:static [@media(max-height:479px)]:order-last [@media(max-height:479px)]:w-full",
        "sm:static sm:order-none sm:w-auto sm:border-t-0 sm:pb-0 sm:[@media(max-height:479px)]:order-none sm:[@media(max-height:479px)]:w-auto",
      )}
    >
      <ul className="grid grid-cols-[1fr_auto_1fr] sm:flex sm:gap-1">
        {NAV.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <Link
              to={to}
              activeOptions={{ exact: true }}
              className={cx(
                "flex h-14 flex-col items-center justify-center gap-0.5 px-2 text-xs font-semibold text-muted transition-colors hover:text-ink",
                "aria-[current=page]:text-brand sm:h-10 sm:flex-row sm:gap-2 sm:rounded-lg sm:px-3 sm:text-[15px] sm:hover:bg-ink/6 sm:pointer-coarse:h-11",
                "sm:aria-[current=page]:bg-brand-soft",
              )}
            >
              {/* Từ 640 đến 768px (điện thoại xoay ngang, phóng to 200%) chỉ còn chữ để đủ chỗ trên một hàng. */}
              <Icon aria-hidden className="size-5 sm:size-4 sm:max-md:hidden" />
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function LogoutButton() {
  const router = useRouter();
  const confirm = useConfirm();
  const logout = useAction(async () => {
    if (hasUnsaved() && !(await confirm(LEAVE_QUESTION))) return;
    await api.logout().catch((error: unknown) => {
      if (!isSignedOut(error)) throw error;
    });
    queryClient.setQueryData(sessionQuery.queryKey, { authenticated: false, passwordSet: true });
    await router.navigate({ to: "/login", ignoreBlocker: true });
    // Dọn dữ liệu cá nhân khỏi bộ nhớ sau khi đã rời trang, để trang cũ không kịp tải lại.
    queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== sessionQuery.queryKey[0] });
  });
  return (
    <Button variant="ghost" size="sm" icon={LogOut} className="ml-auto" loading={logout.isPending} onClick={() => logout.mutate()}>
      Đăng xuất
    </Button>
  );
}
