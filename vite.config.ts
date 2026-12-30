import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/** Chỉ đóng gói trang quản trị. Trang công khai là HTML thuần do máy chủ dựng. */
export default defineConfig({
  root: path.resolve(import.meta.dirname, "src/admin"),
  base: "/admin/",
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  // Mặc định Vite cho đọc mọi tệp trong dự án mà không hỏi mật khẩu, kể cả CSDL trong data/.
  server: { fs: { allow: ["src", "node_modules"].map((name) => path.resolve(import.meta.dirname, name)) } },
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/admin"),
    emptyOutDir: true,
  },
});
