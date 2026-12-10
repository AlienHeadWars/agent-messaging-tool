import type { Git } from "./git.js";
import type { Message } from "@agent-messaging-tool/core";
import { readTree } from "./read-tree.js";
import { runGit } from "./run-git.js";
import { storeRef } from "./store-ref.js";

/** A commit made in the copy, waiting to be pushed to a store branch. */
export interface PendingCommit {
  readonly branch: string;
  readonly commit: string;
}

/**
 * Commits a message onto a store branch, as the copy last fetched it, without checking
 * anything out: the new commit's tree is the branch's tree plus the message's file.
 * @param git The session's copy.
 * @param branch The store branch the message goes on.
 * @param message The message.
 * @param text The message's text, as `formatMessage` wrote it.
 * @returns The commit, ready to push.
 */
export async function commitMessage(git: Git, branch: string, message: Message, text: string): Promise<PendingCommit> {
  const parent = (await runGit(git, ["for-each-ref", "--format=%(objectname)", storeRef(branch)])).trim();
  const entries = parent === "" ? [] : await readTree(git, parent);
  const fileName = `${message.id}.md`;
  if (entries.some((entry) => entry.name === fileName)) {
    throw new Error(`A message with the ID ${message.id} is already on ${branch}. Nothing was sent.`);
  }
  const blob = (await runGit(git, ["hash-object", "-w", "--stdin"], text)).trim();
  const lines = [...entries.map((entry) => entry.line), `100644 blob ${blob}\t${fileName}`];
  const tree = (await runGit(git, ["mktree", "-z"], lines.map((line) => `${line}\0`).join(""))).trim();
  const identity = ["-c", `user.name=${message.from}`, "-c", `user.email=${message.from}@agent-messaging-tool.invalid`];
  const parents = parent === "" ? [] : ["-p", parent];
  const commit = await runGit(git, [...identity, "commit-tree", "--no-gpg-sign", tree, ...parents, "-m", message.id]);
  return { branch, commit: commit.trim() };
}
