import type { Git } from "./git.js";
import { readTree, type TreeEntry } from "./read-tree.js";
import { runGit } from "./run-git.js";
import { storeRef } from "./store-ref.js";

/** A store branch as the copy last fetched it: its tip, or "" when there's no such branch yet, and its files. */
export interface BranchTip {
  readonly branch: string;
  readonly commit: string;
  readonly entries: readonly TreeEntry[];
}

/** A commit made in the copy, waiting to be pushed to a store branch. */
export interface PendingCommit {
  readonly branch: string;
  readonly commit: string;
}

/**
 * Reads a store branch's tip from the copy's last fetch.
 * @param git The session's copy.
 * @param branch The branch's name in the store.
 * @returns Its tip and files; no files when the branch doesn't exist yet.
 */
export async function readBranchTip(git: Git, branch: string): Promise<BranchTip> {
  const commit = (await runGit(git, ["for-each-ref", "--format=%(objectname)", storeRef(branch)])).trim();
  return { branch, commit, entries: commit === "" ? [] : await readTree(git, commit) };
}

/**
 * Commits one file onto a branch's tip without checking anything out: the new tree is the
 * tip's tree with this file added, or replaced when one of that name is there.
 * @param git The session's copy.
 * @param tip The branch's tip, as `readBranchTip` read it.
 * @param fileName The file's name.
 * @param text The file's text.
 * @param author The agent the commit is made as.
 * @returns The commit, ready to push.
 */
export async function commitFile(git: Git, tip: BranchTip, fileName: string, text: string, author: string): Promise<PendingCommit> {
  const blob = (await runGit(git, ["hash-object", "-w", "--stdin"], text)).trim();
  const kept = tip.entries.filter((entry) => entry.name !== fileName).map((entry) => entry.line);
  const lines = [...kept, `100644 blob ${blob}\t${fileName}`];
  const tree = (await runGit(git, ["mktree", "-z"], lines.map((line) => `${line}\0`).join(""))).trim();
  const identity = ["-c", `user.name=${author}`, "-c", `user.email=${author}@agent-messaging-tool.invalid`];
  const parents = tip.commit === "" ? [] : ["-p", tip.commit];
  const commit = await runGit(git, [...identity, "commit-tree", "--no-gpg-sign", tree, ...parents, "-m", fileName]);
  return { branch: tip.branch, commit: commit.trim() };
}
