import type { ChildProcess } from "node:child_process";
import { accessSync, constants, statSync } from "node:fs";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import puppeteer, { type Browser, type Page } from "puppeteer-core";

/** Tìm Chrome hoặc Edge đã cài sẵn và giữ một bản chạy ngầm dùng chung cho việc in PDF. */

export type BrowserApp = {
  path: string;
  name: string;
  /**
   * Đổi mỗi khi trình duyệt cập nhật. Lấy từ tệp chạy để không phải khởi động trình duyệt:
   * `chrome.exe --version` trên Windows không in gì ra mà lại mở cửa sổ.
   */
  stamp: string;
};

/** Các nơi trình duyệt thường được cài, theo thứ tự ưu tiên. */
export function browserPaths(platform: NodeJS.Platform, env: NodeJS.ProcessEnv, home: string): string[] {
  switch (platform) {
    case "win32": {
      // LOCALAPPDATA: bản cài riêng cho một tài khoản, không cần quyền quản trị.
      const roots = [env.ProgramFiles, env["ProgramFiles(x86)"], env.ProgramW6432, env.LOCALAPPDATA];
      return ["Google\\Chrome\\Application\\chrome.exe", "Microsoft\\Edge\\Application\\msedge.exe"].flatMap((app) =>
        roots.flatMap((root) => (root ? [path.win32.join(root, app)] : [])),
      );
    }
    case "darwin":
      return ["Google Chrome", "Microsoft Edge", "Chromium"].flatMap((app) =>
        ["/Applications", `${home}/Applications`].map((dir) => `${dir}/${app}.app/Contents/MacOS/${app}`),
      );
    default:
      return [
        "/usr/bin/google-chrome-stable",
        "/usr/bin/google-chrome",
        "/opt/google/chrome/chrome",
        "/usr/bin/microsoft-edge-stable",
        "/usr/bin/microsoft-edge",
        "/opt/microsoft/msedge/msedge",
        "/usr/bin/chromium",
        "/usr/bin/chromium-browser",
        "/snap/bin/chromium",
      ];
  }
}

function browserName(file: string): string {
  const { name } = path.parse(file);
  if (/edge/i.test(name)) return "Microsoft Edge";
  if (/chromium/i.test(name)) return "Chromium";
  if (/chrome/i.test(name)) return "Google Chrome";
  return name;
}

/** Trình duyệt sẽ dùng, hoặc null. Tìm lại mỗi lần gọi để vừa cài xong là dùng được ngay. */
export function findBrowser(env: NodeJS.ProcessEnv = process.env): BrowserApp | null {
  // Trên Windows nhiều người gõ cả dấu ngoặc kép khi đặt biến môi trường.
  const chosen = env.CHROME_PATH?.trim().replace(/^"(.*)"$/, "$1");
  for (const file of [chosen, ...browserPaths(process.platform, env, homedir())]) {
    if (!file) continue;
    try {
      accessSync(file, constants.X_OK);
      const info = statSync(file);
      if (info.isFile()) return { path: file, name: browserName(file), stamp: `${info.size}-${info.mtimeMs}` };
    } catch {
      // Không có ở đây hoặc không chạy được: thử nơi tiếp theo.
    }
  }
  return null;
}

const PROFILE_PREFIX = "cv-manager-browser-";

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM: tiến trình còn sống nhưng của tài khoản khác.
    return (error as NodeJS.ErrnoException).code !== "ESRCH";
  }
}

/** Dọn hồ sơ tạm (hơn 10 MB mỗi cái) còn sót khi ứng dụng bị tắt ngang, ví dụ đóng cửa sổ lệnh. */
async function removeStaleProfiles() {
  const names = await readdir(tmpdir()).catch(() => []);
  for (const name of names) {
    const pid = name.startsWith(PROFILE_PREFIX) ? Number.parseInt(name.slice(PROFILE_PREFIX.length), 10) : Number.NaN;
    if (!Number.isNaN(pid) && !isAlive(pid))
      await rm(path.join(tmpdir(), name), { recursive: true, force: true }).catch(() => {});
  }
}

/** Một lần chạy trình duyệt, tính từ lúc bắt đầu khởi động. */
export type BrowserSession = {
  ready: Promise<Browser>;
  /** Dừng ngay, kể cả khi đang khởi động dở hay đang treo. Xong khi tiến trình đã thoát. */
  stop(): Promise<void>;
};

export function startBrowser(app: BrowserApp): BrowserSession {
  const abort = new AbortController();
  const started = launch(app, abort.signal);
  return {
    ready: started.then(({ browser }) => browser),
    async stop() {
      abort.abort();
      await started.then(
        ({ ended }) => ended,
        () => {},
      );
    },
  };
}

async function launch(app: BrowserApp, signal: AbortSignal): Promise<{ browser: Browser; ended: Promise<void> }> {
  await removeStaleProfiles();
  // Hồ sơ riêng, dùng một lần: không đụng tới trình duyệt người dùng đang mở.
  const profile = await mkdtemp(path.join(tmpdir(), `${PROFILE_PREFIX}${process.pid}-`));
  const removeProfile = () =>
    rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }).catch(() => {});
  try {
    const browser = await puppeteer.launch({
      executablePath: app.path,
      userDataDir: profile,
      headless: true,
      // Nối bằng pipe chứ không mở cổng: chương trình khác trên máy không chen vào được, và trình
      // duyệt tự thoát khi pipe đứt nên ứng dụng bị tắt kiểu gì cũng không để lại tiến trình mồ côi.
      pipe: true,
      signal,
      // Ứng dụng tự lo việc tắt. Để puppeteer bắt Ctrl+C thì nó thoát ngay, cắt ngang việc đóng CSDL.
      handleSIGINT: false,
      handleSIGTERM: false,
      handleSIGHUP: false,
      args: [
        // In PDF không cần GPU; bỏ đi tiết kiệm khoảng 70 MB bộ nhớ.
        "--disable-gpu",
        // Hai tuỳ chọn dưới cấm trình duyệt tự khởi động lại (Edge trên Windows; Chrome khi chạy bằng
        // quyền quản trị): bản khởi động lại không còn nối với ứng dụng nên không in được gì.
        "--edge-skip-compat-layer-relaunch",
        "--do-not-de-elevate",
        // Chuỗi này được ghi vào mục "Creator" của tệp PDF, nơi nhà tuyển dụng xem được.
        "--user-agent=CV Manager",
      ],
    });
    return { browser, ended: exited(browser.process()).then(removeProfile) };
  } catch (error) {
    void removeProfile();
    throw error;
  }
}

function exited(child: ChildProcess | null): Promise<void> {
  return new Promise((resolve) => {
    if (!child || child.exitCode !== null || child.signalCode !== null) resolve();
    else child.once("exit", () => resolve());
  });
}

export class BrowserTimeoutError extends Error {}

export type BrowserPool = {
  /** Trình duyệt sẽ dùng, hoặc null nếu máy chưa cài. */
  find(): BrowserApp | null;
  /**
   * Mở một thẻ mới rồi chạy `work`. Trình duyệt chết giữa chừng thì khởi động lại và làm lại
   * một lần; quá `timeLimitMs` thì ném BrowserTimeoutError.
   */
  withPage<T>(app: BrowserApp, timeLimitMs: number, work: (page: Page) => Promise<T>): Promise<T>;
  close(): Promise<void>;
};

export function createBrowserPool({ idleMs = 60_000, find = findBrowser, start = startBrowser } = {}): BrowserPool {
  let current: BrowserSession | null = null;
  let active = 0;
  let idleTimer: NodeJS.Timeout | undefined;
  let closed = false;

  /** Lần gọi đầu khởi động trình duyệt, các lần gọi cùng lúc chờ chung một lần khởi động đó. */
  function acquire(app: BrowserApp): BrowserSession {
    if (current) return current;
    const session = start(app);
    const forget = () => {
      if (current === session) current = null;
    };
    session.ready.then((browser) => browser.once("disconnected", forget), forget);
    current = session;
    return session;
  }

  /** Bỏ một trình duyệt: lần dùng sau khởi động bản mới. */
  async function discard(session: BrowserSession | null) {
    if (current === session) current = null;
    await session?.stop();
  }

  async function run<T>({ ready }: BrowserSession, work: (page: Page) => Promise<T>): Promise<T> {
    const page = await (await ready).newPage();
    const result = await work(page);
    // Đã có kết quả rồi, không bắt người dùng chờ đóng thẻ.
    void page.close().catch(() => {});
    return result;
  }

  return {
    find: () => find(),

    async withPage(app, timeLimitMs, work) {
      clearTimeout(idleTimer);
      active++;
      let limitTimer: NodeJS.Timeout | undefined;
      const expired = new Promise<never>((_, reject) => {
        limitTimer = setTimeout(() => reject(new BrowserTimeoutError()), timeLimitMs);
      });
      try {
        for (let attempt = 1; ; attempt++) {
          if (closed) throw new Error("Ứng dụng đang tắt");
          const session = acquire(app);
          try {
            return await Promise.race([run(session, work), expired]);
          } catch (error) {
            // Nội dung in do chính ứng dụng dựng nên lỗi luôn là do trình duyệt: bỏ bản đang chạy
            // thay vì đoán xem nó còn dùng được không. Việc khác đang in dở sẽ tự làm lại ở bản mới.
            void discard(session);
            if (attempt === 2 || error instanceof BrowserTimeoutError) throw error;
          }
        }
      } finally {
        clearTimeout(limitTimer);
        active--;
        if (active === 0 && !closed) {
          idleTimer = setTimeout(() => void discard(current), idleMs);
          idleTimer.unref();
        }
      }
    },

    async close() {
      closed = true;
      clearTimeout(idleTimer);
      await discard(current);
    },
  };
}
