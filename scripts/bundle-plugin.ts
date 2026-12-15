// Builds the plugin's one-file bundles of amt and the MCP server. Installing a plugin copies
// its files and runs no build, so the bundles are committed, and a test fails when they're out
// of date. Run it with `npm run bundle`, after `npm run build`.
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const BUNDLES: Readonly<Record<string, string>> = {
  "plugin/dist/amt.js": "apps/cli/bin/amt.js",
  "plugin/dist/amt-mcp.js": "apps/mcp/bin/amt-mcp.js",
};

/**
 * Builds the plugin's bundles in memory, the same on every machine: no source map, no time
 * and no absolute path in them.
 * @param root The repository's root folder.
 * @returns Each bundle's text, by its path from the root.
 */
export async function buildPluginBundles(root: string): Promise<Map<string, string>> {
  const built = new Map<string, string>();
  for (const [bundle, entry] of Object.entries(BUNDLES)) {
    const result = await build({
      absWorkingDir: root,
      entryPoints: [entry],
      outfile: bundle,
      bundle: true,
      platform: "node",
      format: "esm",
      target: "node22",
      legalComments: "eof",
      write: false,
    });
    built.set(bundle, result.outputFiles.map((file) => file.text).join(""));
  }
  return built;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL("..", import.meta.url));
  for (const [bundle, text] of await buildPluginBundles(root)) {
    await mkdir(dirname(join(root, bundle)), { recursive: true });
    await writeFile(join(root, bundle), text);
  }
}
