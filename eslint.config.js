// The limits here are the ones AGENTS.md sets. Changing one needs the maintainer's approval.
import { builtinModules } from "node:module";
import js from "@eslint/js";
import jsdoc from "eslint-plugin-jsdoc";
import sonarjs from "eslint-plugin-sonarjs";
import tseslint from "typescript-eslint";

const bareBuiltins = builtinModules.filter((name) => !name.startsWith("node:") && !name.startsWith("_"));
const builtinPaths = bareBuiltins.map((name) => ({ name, message: `Import it as "node:${name}".` }));

// The package boundaries. A later block's rule options replace an earlier block's, so each
// block repeats the earlier options alongside its own.
const libraryMayNotImportApps = { group: ["@agent-messaging-tool/cli", "@agent-messaging-tool/mcp", "**/apps/**"], message: "A library never imports an application." };
// A module loaded while the code runs, through a require of its own or through
// process.getBuiltinModule gets round every import rule, so the libraries do none of these.
// The lint guards against slips; it is not a sandbox, and eval or a re-export can still get round it.
const libraryMayNotRequire = { group: ["node:module"], message: "A library loads modules with import alone, so the boundaries hold." };
const noForEach = { selector: "CallExpression[callee.property.name='forEach']", message: "Use for ... of, not forEach." };
const noDynamicImport = { selector: "ImportExpression", message: "A library loads modules with import alone, so the boundaries hold." };
// Matched by name, not as a member of process, so a destructured or bracketed use is caught too.
const noGetBuiltinModule = {
  selector: ":matches(Identifier[name='getBuiltinModule'], Literal[value='getBuiltinModule'])",
  message: "A library loads modules with import alone, so the boundaries hold.",
};
const coreMayNotImportGit = [
  { group: ["@agent-messaging-tool/git-store", "**/git-store/**"], message: "core knows nothing of any store's implementation." },
  { group: ["node:child_process", "child_process"], message: "core runs no programs: that belongs to a store's package." },
];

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
      "no-restricted-syntax": ["error", noForEach],
      "no-restricted-imports": ["error", { paths: builtinPaths }],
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
    files: ["packages/*/src/**/*.ts"],
    rules: {
      "no-restricted-imports": ["error", { paths: builtinPaths, patterns: [libraryMayNotImportApps, libraryMayNotRequire] }],
      "no-restricted-syntax": ["error", noForEach, noDynamicImport, noGetBuiltinModule],
    },
  },
  {
    files: ["packages/core/src/**/*.ts"],
    rules: {
      "no-restricted-imports": ["error", { paths: builtinPaths, patterns: [libraryMayNotImportApps, libraryMayNotRequire, ...coreMayNotImportGit] }],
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
