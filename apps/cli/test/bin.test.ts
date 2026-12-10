import { execFile } from "node:child_process";
import { stat } from "node:fs/promises";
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

  it("works for a user it has never run for, keeping store copies in a folder only they can read", async () => {
    const home = await makeTempFolder();
    const store = join(home, "agent-store.git");
    await run("git", ["init", "--bare", "--quiet", store]);
    const env = { ...process.env, HOME: home, USERPROFILE: home, AMT_STORE: store };

    const { stdout } = await run(process.execPath, [bin, "agents", "add", "ada", "Writes the build scripts"], { env });

    expect(stdout).toBe("Added ada.\n");
    const copies = await stat(join(home, ".cache", "agent-messaging-tool"));
    // Windows has no POSIX modes to check; there the folder sits in the user's own profile.
    if (process.platform !== "win32") {
      expect(copies.mode & 0o777).toBe(0o700);
    }
  });
});
