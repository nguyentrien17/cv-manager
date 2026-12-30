import { createRootRoute, createRoute, createRouter, Outlet, redirect } from "@tanstack/react-router";
import { EditorPage } from "./editor/EditorPage";
import { DashboardPage } from "./pages/DashboardPage";
import { LoginPage } from "./pages/LoginPage";
import { ProfilePage } from "./pages/ProfilePage";
import { SettingsPage } from "./pages/SettingsPage";
import { queryClient, sessionQuery } from "./queries";
import { AppShell } from "./shell/AppShell";
import { NotFound, RouteError, SignedInLayout } from "./shell/RouteScreens";

const root = createRootRoute({ component: Outlet });

const login = createRoute({
  getParentRoute: () => root,
  path: "/login",
  // Phải ghi đè bằng undefined: router trộn kết quả này với địa chỉ gốc, bỏ trống thì giá trị sai vẫn lọt qua.
  validateSearch: (search: Record<string, unknown>): { next?: string } => ({
    next: typeof search.next === "string" && /^\/(?!\/)/.test(search.next) ? search.next : undefined,
  }),
  component: LoginPage,
});

/** Mọi trang bên trong đều cần đăng nhập. */
const guarded = createRoute({
  getParentRoute: () => root,
  id: "guarded",
  beforeLoad: async ({ location }) => {
    const session = await queryClient.fetchQuery(sessionQuery);
    if (!session.authenticated)
      throw redirect({ to: "/login", search: location.pathname === "/" ? {} : { next: location.pathname } });
  },
  component: SignedInLayout,
});

/** Các trang có thanh điều hướng chung. */
const shell = createRoute({ getParentRoute: () => guarded, id: "shell", component: AppShell });
const dashboard = createRoute({ getParentRoute: () => shell, path: "/", component: DashboardPage });
const profile = createRoute({ getParentRoute: () => shell, path: "/profile", component: ProfilePage });
const settings = createRoute({ getParentRoute: () => shell, path: "/settings", component: SettingsPage });

/** Trang soạn dùng trọn màn hình, có thanh công cụ riêng. */
const editor = createRoute({ getParentRoute: () => guarded, path: "/cv/$id", component: EditorPage });

export const router = createRouter({
  routeTree: root.addChildren([login, guarded.addChildren([shell.addChildren([dashboard, profile, settings]), editor])]),
  basepath: "/admin",
  defaultPreload: false,
  defaultErrorComponent: RouteError,
  defaultNotFoundComponent: NotFound,
  scrollRestoration: true,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
