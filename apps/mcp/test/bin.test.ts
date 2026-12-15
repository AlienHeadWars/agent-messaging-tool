import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { makeStore } from "../../../packages/git-store/test/support/stores.js";
import { makeTempFolder } from "../../../packages/git-store/test/support/temp-folder.js";

const bin = fileURLToPath(new URL("../bin/amt-mcp.js", import.meta.url));

describe("the amt-mcp command", () => {
  it("serves amt's tools over standard input and output, as Claude Code starts it", async () => {
    const home = await makeTempFolder();
    const store = await makeStore([{ name: "ada", role: "Writes the build scripts" }]);
    const env = { ...process.env, HOME: home, USERPROFILE: home, AMT_STORE: store } as Record<string, string>;
    const client = new Client({ name: "test-client", version: "0.0.0" });
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [bin], env }));

    try {
      const joined = await client.callTool({ name: "join", arguments: { name: "ada" } });
      const inbox = await client.callTool({ name: "inbox", arguments: {} });

      expect(joined.isError).toBeFalsy();
      expect(inbox.content).toEqual([{ type: "text", text: "No unread messages.\n" }]);
    } finally {
      await client.close();
    }
  });
});
