// The limits here are the ones AGENTS.md sets. Changing one needs the maintainer's approval.
import { builtinModules } from "node:module";
import js from "@eslint/js";
import jsdoc from "eslint-plugin-jsdoc";
import sonarjs from "eslint-plugin-sonarjs";
import tseslint from "typescript-eslint";

const bareBuiltins = builtinModules.filter((name) => !name.startsWith("node:") && !name.startsWith("_"));

export default tseslint.config(
  { ignores: ["**/dist/", "**/coverage/", "**/node_modules/"] },
  {
    // AGENTS.md forbids eslint-disable in any form, so inline config is switched off rather than policed.
    linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: "error" },
  },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    plugins: { jsdoc, sonarjs },
    rules: {
      complexity: ["error", 5],
      "sonarjs/cognitive-complexity": ["error", 8],
      "max-depth": ["error", 3],
      "max-lines-per-function": ["error", { max: 50, skipBlankLines: true, skipComments: true }],
      "max-lines": ["error", { max: 300, skipBlankLines: true, skipComments: true }],
      "@typescript-eslint/explicit-function-return-type": "error",
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-floating-promises": "error",
      "id-length": ["error", { min: 2, exceptions: ["i"], properties: "never" }],
      "no-restricted-syntax": [
        "error",
        { selector: "CallExpression[callee.property.name='forEach']", message: "Use for ... of, not forEach." },
      ],
      "no-restricted-imports": [
        "error",
        { paths: bareBuiltins.map((name) => ({ name, message: `Import it as "node:${name}".` })) },
      ],
      "jsdoc/require-jsdoc": [
        "error",
        {
          publicOnly: true,
          require: { FunctionDeclaration: true },
          contexts: ["TSInterfaceDeclaration", "TSTypeAliasDeclaration", "ExportNamedDeclaration > VariableDeclaration"],
        },
      ],
    },
  },
  {
    files: ["**/test/**/*.ts"],
    rules: {
      "max-lines-per-function": "off",
      "max-lines": "off",
      "sonarjs/cognitive-complexity": "off",
    },
  },
  {
    files: ["**/*.js"],
    ...tseslint.configs.disableTypeChecked,
  },
);
