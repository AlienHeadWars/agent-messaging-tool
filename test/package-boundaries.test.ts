import { ESLint, Linter } from "eslint";
import { describe, expect, it } from "vitest";

// Each check asks the real config which import and syntax rules apply to a file in that
// package, then runs just those on one snippet, so the test proves the config, not a copy of it.
const BOUNDARY_RULES = ["no-restricted-imports", "no-restricted-syntax"];

async function boundaryRules(file: string): Promise<Linter.RulesRecord> {
  const config = await new ESLint().calculateConfigForFile(file);
  return Object.fromEntries(BOUNDARY_RULES.map((name) => [name, config?.rules?.[name] ?? "off"]));
}

async function refusals(file: string, source: string): Promise<string[]> {
  const messages = new Linter().verify(source, {
    languageOptions: { ecmaVersion: "latest", sourceType: "module" },
    rules: await boundaryRules(file),
  });
  return messages.map((message) => message.message);
}

describe("the package boundaries", () => {
  it("stops core importing git-store, by name or by path", async () => {
    expect(await refusals("packages/core/src/probe.ts", 'import { x } from "@agent-messaging-tool/git-store";')).toHaveLength(1);
    expect(await refusals("packages/core/src/probe.ts", 'import { x } from "../../git-store/src/index.js";')).toHaveLength(1);
  });

  it("stops core running programs through node:child_process", async () => {
    expect(await refusals("packages/core/src/probe.ts", 'import { execFile } from "node:child_process";')).toHaveLength(1);
  });

  it("stops either library importing an application", async () => {
    for (const library of ["core", "git-store"]) {
      const file = `packages/${library}/src/probe.ts`;
      expect(await refusals(file, 'import { x } from "@agent-messaging-tool/cli";')).toHaveLength(1);
      expect(await refusals(file, 'import { x } from "../../../apps/mcp/src/index.js";')).toHaveLength(1);
    }
  });

  it("stops either library loading a module while it runs, which would get round the import rules", async () => {
    for (const library of ["core", "git-store"]) {
      const file = `packages/${library}/src/probe.ts`;
      expect(await refusals(file, 'const programs = await import("node:child_process");')).toHaveLength(1);
    }
  });

  it("stops either library making its own require, which would get round the import rules", async () => {
    for (const library of ["core", "git-store"]) {
      const file = `packages/${library}/src/probe.ts`;
      expect(await refusals(file, 'import { createRequire } from "node:module";')).toHaveLength(1);
    }
  });

  it("lets git-store use core and run git", async () => {
    const file = "packages/git-store/src/probe.ts";
    expect(await refusals(file, 'import { x } from "@agent-messaging-tool/core";\nimport { execFile } from "node:child_process";')).toEqual([]);
  });
});
