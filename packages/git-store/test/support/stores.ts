import { join } from "node:path";
import type { Agent } from "@agent-messaging-tool/core";
import type { Copy } from "../../src/copy.js";
import type { Git, GitResult } from "../../src/git.js";
import { makeGit } from "../../src/make-git.js";
import { runGit } from "../../src/run-git.js";
import { makeTempFolder } from "./temp-folder.js";

/** Makes an empty bare store in a temporary folder, with the address book on `meta` when given one. */
export async function makeStore(addressBook?: readonly Agent[]): Promise<string> {
  const path = join(await makeTempFolder(), "store.git");
  const git = makeGit(path, "git");
  await runGit(git, ["init", "--bare", "--quiet"]);
  if (addressBook !== undefined) {
    await writeFileOnBranch(git, "meta", "agents.json", JSON.stringify(addressBook, null, 2));
  }
  return path;
}

/** Commits one file, alone, as the tip of a branch in a bare repository. */
export async function writeFileOnBranch(git: Git, branch: string, fileName: string, text: string): Promise<void> {
  const blob = (await runGit(git, ["hash-object", "-w", "--stdin"], text)).trim();
  const tree = (await runGit(git, ["mktree"], `100644 blob ${blob}\t${fileName}\n`)).trim();
  const identity = ["-c", "user.name=test", "-c", "user.email=test@example.invalid"];
  const commit = (await runGit(git, [...identity, "commit-tree", "--no-gpg-sign", tree, "-m", fileName])).trim();
  await runGit(git, ["update-ref", `refs/heads/${branch}`, commit]);
}

/** Commits a folder holding one file, alone, as the tip of a branch in a bare repository. */
export async function writeFolderOnBranch(git: Git, branch: string, folder: string, fileName: string, text: string): Promise<void> {
  const blob = (await runGit(git, ["hash-object", "-w", "--stdin"], text)).trim();
  const inner = (await runGit(git, ["mktree"], `100644 blob ${blob}\t${fileName}\n`)).trim();
  const tree = (await runGit(git, ["mktree"], `040000 tree ${inner}\t${folder}\n`)).trim();
  const identity = ["-c", "user.name=test", "-c", "user.email=test@example.invalid"];
  const commit = (await runGit(git, [...identity, "commit-tree", "--no-gpg-sign", tree, "-m", folder])).trim();
  await runGit(git, ["update-ref", `refs/heads/${branch}`, commit]);
}

/** Makes a session's own copy of a store, in a fresh temporary folder. */
export async function makeCopy(store: string): Promise<Copy> {
  return { git: makeGit(join(await makeTempFolder(), "copy.git"), "git"), store };
}

/** Lists a store's branches. */
export async function storeBranches(store: string): Promise<string[]> {
  const listing = await runGit(makeGit(store, "git"), ["for-each-ref", "--format=%(refname:lstrip=2)", "refs/heads/"]);
  return listing.split("\n").filter((line) => line !== "");
}

/** Counts the commits on one of a store's branches. */
export async function commitCount(store: string, branch: string): Promise<number> {
  return Number((await runGit(makeGit(store, "git"), ["rev-list", "--count", `refs/heads/${branch}`])).trim());
}

/** Wraps a `Git` so that `beforePush` runs before each of its first `times` pushes. */
export function beforeEachPush(git: Git, times: number, beforePush: () => Promise<unknown>): Git {
  let remaining = times;
  return {
    run: async (args: readonly string[], input?: string): Promise<GitResult> => {
      if (args[0] === "push" && remaining > 0) {
        remaining -= 1;
        await beforePush();
      }
      return git.run(args, input);
    },
  };
}
