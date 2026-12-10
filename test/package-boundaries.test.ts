import { ESLint, Linter } from "eslint";
import { describe, expect, it } from "vitest";

// Each check asks the real config which import rule applies to a file in that package, then
// runs just that rule on one import, so the test proves the config, not a copy of it.
async function refusals(file: string, source: string): Promise<string[]> {
  const config = await new ESLint().calculateConfigForFile(file);
  const rule = config?.rules?.["no-restricted-imports"];
  const messages = new Linter().verify(source, {
    languageOptions: { ecmaVersion: "latest", sourceType: "module" },
    rules: { "no-restricted-imports": rule ?? "off" },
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

  it("lets git-store use core and run git", async () => {
    const file = "packages/git-store/src/probe.ts";
    expect(await refusals(file, 'import { x } from "@agent-messaging-tool/core";\nimport { execFile } from "node:child_process";')).toEqual([]);
  });
});
