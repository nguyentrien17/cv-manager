/**
 * Trả tiêu điểm bàn phím về chỗ hợp lý khi phần đang giữ nó biến mất: đóng hộp thoại, xoá một mục,
 * thanh Lưu ẩn đi. Không có việc này thì trình duyệt đưa tiêu điểm về đầu trang và người dùng bàn phím
 * phải bấm Tab lại từ đầu. Làm một lần ở đây để không màn hình nào phải tự lo.
 */

/** Phần chỉ hiện thoáng qua, không phải nơi để quay về. */
const PASSING = '[role="menu"], [data-sonner-toaster]';
const DIALOG = '[role="dialog"], [role="alertdialog"]';
/** Chỉ nhận nút và liên kết: đưa vào ô nhập thì điện thoại bật bàn phím lên. */
const STOPS = 'a[href], button:not(:disabled, [aria-disabled="true"])';
/** Đợi lâu hơn các nơi tự đặt tiêu điểm (tên trang vừa mở, ô vừa thêm), chỉ can thiệp khi không nơi nào đặt. */
const SETTLE_MS = 80;

/** Phần tử từng giữ tiêu điểm và chỗ của nó, đủ để tìm hàng xóm sau khi nó đã bị gỡ. */
type Spot = { element: HTMLElement; path: { parent: Element; index: number }[]; byKeyboard: boolean };

let focused: Element | null = null;
/** Chỗ gần nhất trong từng hộp thoại, và trong trang (khoá là body). */
const spots = new WeakMap<Element, Spot>();

function spotOf(element: HTMLElement): Spot {
  const path: Spot["path"] = [];
  const root = document.getElementById("root");
  // Dừng trước gốc: cả màn hình đã thay thì là sang trang khác, không còn hàng xóm nào để tìm.
  for (let child: Element = element; child.parentElement && child.parentElement !== root; child = child.parentElement)
    path.push({ parent: child.parentElement, index: [...child.parentElement.children].indexOf(child) });
  return { element, path, byKeyboard: element.matches(":focus-visible") };
}

function stopsIn(root: Element): HTMLElement[] {
  return [root, ...root.querySelectorAll(STOPS)].filter(
    (item): item is HTMLElement =>
      item instanceof HTMLElement &&
      item.matches(STOPS) &&
      item.tabIndex >= 0 &&
      !item.closest(PASSING) &&
      item.checkVisibility({ visibilityProperty: true }),
  );
}

/** Phần đứng vào chỗ vừa trống, không có thì phần ngay trước; vẫn không có thì tìm rộng ra ngoài. */
function neighbourOf({ path }: Spot): HTMLElement | undefined {
  for (const { parent, index } of path) {
    if (!parent.isConnected) continue;
    const around = [...parent.children];
    for (const next of around.slice(index)) {
      const first = stopsIn(next)[0];
      if (first) return first;
    }
    for (const previous of around.slice(0, index).reverse()) {
      const last = stopsIn(previous).at(-1);
      if (last) return last;
    }
  }
}

function returnFocus() {
  const spot = spots.get([...document.querySelectorAll(DIALOG)].at(-1) ?? document.body);
  if (!spot) return;
  // Người dùng chuột đang nhìn chỗ khác thì không kéo trang theo.
  const options = { preventScroll: !spot.byKeyboard };
  spot.element.focus(options);
  if (document.activeElement !== spot.element) neighbourOf(spot)?.focus(options);
}

/** Gọi một lần khi mở ứng dụng. */
export function keepFocus() {
  document.addEventListener("focusin", ({ target }) => {
    if (!(target instanceof HTMLElement)) return;
    focused = target;
    if (!target.closest(PASSING)) spots.set(target.closest(DIALOG) ?? document.body, spotOf(target));
  });
  const isLost = () => document.activeElement === document.body;
  new MutationObserver(() => {
    if (!focused || focused.isConnected || !isLost()) return;
    focused = null;
    setTimeout(() => isLost() && returnFocus(), SETTLE_MS);
  }).observe(document.body, { childList: true, subtree: true });
}
