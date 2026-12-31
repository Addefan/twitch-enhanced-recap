import js from "@eslint/js";
import stylistic from "@stylistic/eslint-plugin";
import globals from "globals";

export default [
  { ignores: ["dist/**", "assets/vendor/**"] },
  js.configs.recommended,
  {
    languageOptions: { ecmaVersion: 2023, sourceType: "module" },
    plugins: { "@stylistic": stylistic },
    rules: {
      "no-unused-vars": "warn",
      "no-var": "error",
      "one-var": ["error", "never"],
      curly: ["error", "multi-line"],
      "prefer-const": "error",
      "object-shorthand": "error",
      "no-duplicate-imports": "error",
      "no-empty": ["error", { allowEmptyCatch: true }],
      "@stylistic/arrow-parens": ["error", "always"],
      "@stylistic/array-bracket-spacing": ["error", "never"],
      "@stylistic/object-curly-spacing": ["error", "always"],
      "@stylistic/comma-dangle": ["error", "always-multiline"],
      "@stylistic/max-statements-per-line": ["error", { max: 1 }],
      "@stylistic/max-len": [
        "error",
        {
          code: 120,
          comments: 100,
          tabWidth: 2,
          ignoreUrls: true,
        },
      ],
      "@stylistic/linebreak-style": ["error", "unix"],
      "@stylistic/quotes": ["error", "double", { avoidEscape: true }],
      "@stylistic/semi": ["error", "always"],
    },
  },
  {
    files: ["assets/js/**/*.js"],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ["tools/**/*.js", "tests/**/*.js", "*.js"],
    languageOptions: { globals: globals.nodeBuiltin },
  },
];
