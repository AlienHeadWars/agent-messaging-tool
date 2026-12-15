// Builds the plugin's one-file bundles of amt and the MCP server, and the notices for the
// packages they hold. Installing a plugin copies its files and runs no build, so they're
// committed, and a test fails when they're out of date. Run `npm run build`, then `npm run bundle`.
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const BUNDLES: Readonly<Record<string, string>> = {
  "plugin/dist/amt.js": "apps/cli/bin/amt.js",
  "plugin/dist/amt-mcp.js": "apps/mcp/bin/amt-mcp.js",
};

const NOTICES = "plugin/THIRD_PARTY_NOTICES.md";

interface PackageJson {
  readonly name: string;
  readonly version: string;
  readonly license: string;
}

/** The folder of the package a bundled file came from, or undefined for this repository's own code. */
function packageFolder(input: string): string | undefined {
  const at = input.lastIndexOf("node_modules/");
  if (at === -1) {
    return undefined;
  }
  const parts = input.slice(at).split("/");
  const nameParts = parts[1]?.startsWith("@") === true ? 3 : 2;
  return input.slice(0, at) + parts.slice(0, nameParts).join("/");
}

async function notice(root: string, folder: string): Promise<string> {
  const manifest = JSON.parse(await readFile(join(root, folder, "package.json"), "utf8")) as PackageJson;
  const licenceFile = (await readdir(join(root, folder))).find((file) => /^licen[cs]e/i.test(file));
  if (licenceFile === undefined) {
    throw new Error(`${manifest.name} has no licence file to copy into the notices.`);
  }
  const text = (await readFile(join(root, folder, licenceFile), "utf8")).replaceAll("\r\n", "\n").trim();
  return `## ${manifest.name} ${manifest.version} (${manifest.license})\n\n\`\`\`text\n${text}\n\`\`\`\n`;
}

async function writeNotices(root: string, folders: ReadonlySet<string>): Promise<string> {
  // A package nested in another's folder is often the same name and version as one at the top.
  const sections = [...new Set(await Promise.all([...folders].map((folder) => notice(root, folder))))].sort();
  return `# Third-Party Notices\n\nThe bundles in \`dist/\` hold code from these packages, under their own licences.\n\n${sections.join("\n")}`;
}

/**
 * Builds the plugin's bundles and their notices in memory, the same on every machine: no
 * source map, no time and no absolute path in them.
 * @param root The repository's root folder.
 * @returns Each file's text, by its path from the root.
 */
export async function buildPluginBundles(root: string): Promise<Map<string, string>> {
  const built = new Map<string, string>();
  const folders = new Set<string>();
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
      metafile: true,
      write: false,
    });
    built.set(bundle, result.outputFiles.map((file) => file.text).join(""));
    for (const input of Object.keys(result.metafile.inputs)) {
      const folder = packageFolder(input);
      if (folder !== undefined) {
        folders.add(folder);
      }
    }
  }
  built.set(NOTICES, await writeNotices(root, folders));
  return built;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL("..", import.meta.url));
  for (const [file, text] of await buildPluginBundles(root)) {
    await mkdir(dirname(join(root, file)), { recursive: true });
    await writeFile(join(root, file), text);
  }
}
