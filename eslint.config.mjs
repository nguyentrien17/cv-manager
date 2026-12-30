import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["node_modules/**", "dist/**", "dist-public/**", "data/**"] },
  ...tseslint.configs.recommended,
  reactHooks.configs.flat.recommended,
);
