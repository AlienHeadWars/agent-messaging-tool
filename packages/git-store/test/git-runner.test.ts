import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { makeGit } from "../src/make-git.js";
import { runGit } from "../src/run-git.js";
import { makeTempFolder } from "./support/temp-folder.js";

describe("makeGit", () => {
  it("runs git in the repository it was made for and returns what git printed", async () => {
    const folder = await makeTempFolder();
    const git = makeGit(join(folder, "copy.git"), "git");
    expect((await git.run(["init", "--bare", "--quiet"])).exitCode).toBe(0);
    const result = await git.run(["rev-parse", "--is-bare-repository"]);
    expect(result).toEqual({ exitCode: 0, stdout: "true\n", stderr: "" });
  });

  it("passes text to git's standard input", async () => {
    const folder = await makeTempFolder();
    const git = makeGit(join(folder, "copy.git"), "git");
    await git.run(["init", "--bare", "--quiet"]);
    const written = await git.run(["hash-object", "-w", "--stdin"], "hello\n");
    const read = await git.run(["cat-file", "blob", written.stdout.trim()]);
    expect(read.stdout).toBe("hello\n");
  });

  it("reports a failing git command by its exit code and error text, without throwing", async () => {
    const folder = await makeTempFolder();
    const git = makeGit(join(folder, "missing.git"), "git");
    const result = await git.run(["rev-parse", "HEAD"]);
    expect(result.exitCode).not.toBe(0);
    expect(result.stderr).toContain("not a git repository");
  });

  it("reports how git ended even when git exits without reading the input it was given", async () => {
    const folder = await makeTempFolder();
    const git = makeGit(join(folder, "copy.git"), "git");
    const result = await git.run(["--version"], "x".repeat(8 * 1024 * 1024));
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatch(/^git version /);
  });

  it("throws when the git program can't be started at all", async () => {
    const folder = await makeTempFolder();
    const git = makeGit(join(folder, "copy.git"), "no-such-git-program");
    await expect(git.run(["--version"])).rejects.toThrow("no-such-git-program");
  });
});

describe("runGit", () => {
  it("returns what git printed when it succeeds", async () => {
    const folder = await makeTempFolder();
    const git = makeGit(join(folder, "copy.git"), "git");
    await runGit(git, ["init", "--bare", "--quiet"]);
    expect(await runGit(git, ["rev-parse", "--is-bare-repository"])).toBe("true\n");
  });

  it("throws with git's own error text when it fails", async () => {
    const folder = await makeTempFolder();
    const git = makeGit(join(folder, "missing.git"), "git");
    await expect(runGit(git, ["rev-parse", "HEAD"])).rejects.toThrow(/git rev-parse HEAD failed: .*not a git repository/);
  });
});
