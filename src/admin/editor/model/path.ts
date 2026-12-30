/**
 * Đọc và sửa một ô trong CV theo đường dẫn dạng "content.sections.0.title".
 *
 * Cùng một chuỗi này vừa là chỗ cần sửa, vừa là khoá gộp khi gõ liên tục, vừa là vị trí lỗi
 * máy chủ trả về, vừa là thuộc tính data-path để tìm ô trên màn hình.
 */

type Tree = Record<string, unknown>;

const isTree = (value: unknown): value is Tree => typeof value === "object" && value !== null;

export function getAt(root: unknown, path: string): unknown {
  let node = root;
  for (const key of path.split(".")) {
    if (!isTree(node)) return undefined;
    node = node[key];
  }
  return node;
}

/** Trả về bản mới; phần không đổi giữ nguyên tham chiếu để giao diện không phải vẽ lại. */
export function updateAt<T, V = unknown>(root: T, path: string, change: (value: V) => V): T {
  const step = (node: unknown, keys: string[]): unknown => {
    if (keys.length === 0) return change(node as V);
    const [key, ...rest] = keys;
    if (!isTree(node) || !(key in node)) throw new Error(`CV không có ô "${path}"`);
    const after = step(node[key], rest);
    if (Object.is(after, node[key])) return node;
    return Array.isArray(node) ? node.with(Number(key), after) : { ...node, [key]: after };
  };
  return step(root, path.split(".")) as T;
}

export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const next = list.slice();
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/**
 * Nơi sâu nhất chứa mọi chỗ khác nhau giữa hai bản, để sau khi hoàn tác còn đưa người dùng
 * tới đúng chỗ vừa đổi. Trả về null nếu hai bản là một.
 */
export function changedPath(before: unknown, after: unknown): string | null {
  if (Object.is(before, after)) return null;
  const path: string[] = [];
  let a = before;
  let b = after;
  while (isTree(a) && isTree(b)) {
    const from: Tree = a;
    const to: Tree = b;
    const changed = Object.keys({ ...from, ...to }).filter((key) => !Object.is(from[key], to[key]));
    if (Array.isArray(a) && Array.isArray(b) && a.length !== b.length) {
      // Vừa có thêm phần tử: chỉ thẳng vào phần tử đó.
      if (b.length > a.length) path.push(changed[0]);
      break;
    }
    if (changed.length !== 1) break;
    path.push(changed[0]);
    a = from[changed[0]];
    b = to[changed[0]];
  }
  return path.join(".");
}
