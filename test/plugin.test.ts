import { execFile } from "node:child_process";
import { readFile, rename, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { describe, expect, it } from "vitest";
import { shellQuote } from "../apps/mcp/src/shell-quote.js";
import { makeStore } from "../packages/git-store/test/support/stores.js";
import { makeTempFolder } from "../packages/git-store/test/support/temp-folder.js";
import { buildPluginBundles } from "../scripts/bundle-plugin.js";

const run = promisify(execFile);
const root = fileURLToPath(new URL("..", import.meta.url));
const plugin = join(root, "plugin");
const amtBundle = join(plugin, "dist", "amt.js");

interface PluginManifest {
  readonly name: string;
  readonly userConfig?: unknown;
  readonly mcpServers: Readonly<Record<string, { readonly command: string; readonly args: readonly string[]; readonly env?: unknown }>>;
}

interface Marketplace {
  readonly name: string;
  readonly plugins: readonly { readonly name: string; readonly source: string }[];
}

async function readJson<Shape>(path: string): Promise<Shape> {
  return JSON.parse(await readFile(path, "utf8")) as Shape;
}

/** Starts the plugin's MCP bundle as Claude Code does, with a home of its own, and a real client on it. */
async function startBundle(store: string, home: string): Promise<Client> {
  const env = { ...process.env, HOME: home, USERPROFILE: home, AMT_STORE: store } as Record<string, string>;
  const client = new Client({ name: "test-client", version: "0.0.0" });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [join(plugin, "dist", "amt-mcp.js")], env }));
  return client;
}

function textOf(result: Awaited<ReturnType<Client["callTool"]>>): string {
  return (result.content as readonly { readonly text: string }[]).map((part) => part.text).join("");
}

describe("the plugin", () => {
  it("has bundles, and notices for the packages they hold, that are what the source builds today, since installing a plugin runs no build", async () => {
    const built = await buildPluginBundles(root);
    expect([...built.keys()].sort()).toEqual(["plugin/THIRD_PARTY_NOTICES.md", "plugin/dist/amt-mcp.js", "plugin/dist/amt.js"]);

    for (const [path, text] of built) {
      expect(await readFile(join(root, path), "utf8"), `${path} is out of date: run npm run build && npm run bundle`).toBe(text);
    }
  });

  it("is offered by the repository's marketplace under the name its manifest gives", async () => {
    const marketplace = await readJson<Marketplace>(join(root, ".claude-plugin", "marketplace.json"));
    const manifest = await readJson<PluginManifest>(join(plugin, ".claude-plugin", "plugin.json"));

    expect(marketplace.plugins).toEqual([expect.objectContaining({ name: manifest.name, source: "./plugin" })]);
  });

  it("is installed by the lines the README gives, in one step or two", async () => {
    const readme = await readFile(join(root, "README.md"), "utf8");
    const marketplace = await readJson<Marketplace>(join(root, ".claude-plugin", "marketplace.json"));
    const manifest = await readJson<PluginManifest>(join(plugin, ".claude-plugin", "plugin.json"));

    expect(readme).toContain(`/plugin install ${manifest.name} --marketplace AlienHeadWars/agent-messaging-tool`);
    expect(readme).toContain("/plugin marketplace add AlienHeadWars/agent-messaging-tool");
    expect(readme).toContain(`/plugin install ${manifest.name}@${marketplace.name}`);
  });

  it("starts its MCP server from its own bundle, with the store from Claude Code's settings, since the app can't set a plugin's options", async () => {
    const manifest = await readJson<PluginManifest>(join(plugin, ".claude-plugin", "plugin.json"));
    const server = manifest.mcpServers["amt"];

    expect(server?.command).toBe("node");
    expect(server?.args).toEqual(["${CLAUDE_PLUGIN_ROOT}/dist/amt-mcp.js"]);
    // A required option left unset stops Claude Code starting the server at all, with nothing said.
    expect(server?.env).toBeUndefined();
    expect(manifest.userConfig).toBeUndefined();
  });

  it("is given its store by the settings the README shows", async () => {
    const readme = await readFile(join(root, "README.md"), "utf8");
    const snippet = /## Use It from Claude Code[\s\S]*?```json\r?\n([\s\S]*?)```/.exec(readme)?.[1];

    expect(JSON.parse(snippet ?? "")).toEqual({ env: { AMT_STORE: expect.stringMatching(/^https:\/\/\S+\.git$/) as unknown } });
  });

  it("has no bin folder, which would stop claude.ai installing it for cloud sessions", async () => {
    await expect(stat(join(plugin, "bin"))).rejects.toThrow();
  });

  it("has a skill that says when to use it", async () => {
    const skill = await readFile(join(plugin, "skills", "amt", "SKILL.md"), "utf8");

    expect(skill).toMatch(/^---\r?\ndescription: .+\r?\n---\r?\n/);
  });

  it("serves an agent from its bundle: join, then the inbox, on a real store", async () => {
    const store = await makeStore([
      { name: "ada", role: "Writes the build scripts" },
      { name: "bob", role: "Reviews the docs" },
    ]);
    const home = await makeTempFolder();
    const ada = await startBundle(store, home);
    const bob = await startBundle(store, home);

    try {
      await ada.callTool({ name: "join", arguments: { name: "ada" } });
      await ada.callTool({ name: "send", arguments: { to: ["bob"], subject: "Hi", body: "The build is green." } });
      const joined = textOf(await bob.callTool({ name: "join", arguments: { name: "bob" } }));
      const inbox = textOf(await bob.callTool({ name: "inbox", arguments: {} }));

      expect(joined).toContain(`node ${shellQuote(amtBundle)} listen --wake --for 55 --as bob --store ${shellQuote(store)}`);
      expect(inbox).toMatch(/^\d{8}T\d{6}Z-ada-hi {2}from ada {2}Hi\n$/);
    } finally {
      await ada.close();
      await bob.close();
    }
  });

  it("wakes an agent when its shell runs the command join gives, with a store in a folder whose name holds a quote, a space and a dollar", async () => {
    const made = await makeStore([
      { name: "ada", role: "Writes the build scripts" },
      { name: "bob", role: "Reviews the docs" },
    ]);
    const store = join(dirname(made), "ada's $team store.git");
    await rename(made, store);
    const home = await makeTempFolder();
    const ada = await startBundle(store, home);
    const bob = await startBundle(store, home);
    let command: string | undefined;
    try {
      await ada.callTool({ name: "join", arguments: { name: "ada" } });
      await ada.callTool({ name: "send", arguments: { to: ["bob"], subject: "Hi", body: "The build is green." } });
      command = /^(node .+)$/m.exec(textOf(await bob.callTool({ name: "join", arguments: { name: "bob" } })))?.[1];
    } finally {
      await ada.close();
      await bob.close();
    }
    expect(command).toContain(shellQuote(store));

    // Claude Code's shell is bash, Git Bash on Windows, and the agent runs the command as given.
    const listening = run("bash", ["-c", command ?? ""], { env: { ...process.env, HOME: home, USERPROFILE: home, AMT_STORE: undefined } });

    await expect(listening).rejects.toMatchObject({ code: 2, stderr: expect.stringContaining("new mail for bob from ada") as unknown });
  });

});
