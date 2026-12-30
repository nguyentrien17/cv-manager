import { useEditor } from "../state";

/** Lỗi thuộc về cả danh sách (quá nhiều phần tử), không gắn được với ô nhập nào. */
export function ListError({ path }: { path: string }) {
  const error = useEditor((state) => state.errors[path]);
  return error ? (
    <p role="alert" className="text-sm text-danger">
      {error}
    </p>
  ) : null;
}
