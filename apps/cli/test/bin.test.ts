import { execFile } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import { makeTempFolder } from "../../../packages/git-store/test/support/temp-folder.js";

const run = promisify(execFile);
const bin = fileURLToPath(new URL("../bin/amt.js", import.meta.url));

describe("the amt command", () => {
  it("runs from its built bin, as npm link installs it", async () => {
    const { stdout } = await run(process.execPath, [bin, "--help"]);

    expect(stdout).toContain("amt send --to <names> --subject <text>");
  });

  it("works on a machine where it has never run, making its own folder for store copies", async () => {
    const machine = await makeTempFolder();
    const store = join(machine, "agent-store.git");
    await run("git", ["init", "--bare", "--quiet", store]);
    const env = { ...process.env, TMPDIR: machine, TEMP: machine, TMP: machine, AMT_STORE: store };

    const { stdout } = await run(process.execPath, [bin, "agents", "add", "ada", "Writes the build scripts"], { env });

    expect(stdout).toBe("Added ada.\n");
  });
});
