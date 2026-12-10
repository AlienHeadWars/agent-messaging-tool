import type { Message } from "@agent-messaging-tool/core";
import { commitFile, readBranchTip, type PendingCommit } from "./commit-file.js";
import type { Git } from "./git.js";

/**
 * Commits a message onto a store branch, as the copy last fetched it.
 * @param git The session's copy.
 * @param branch The store branch the message goes on.
 * @param message The message.
 * @param text The message's text, as `formatMessage` wrote it.
 * @returns The commit, ready to push. It throws when the branch already holds a message with this ID.
 */
export async function commitMessage(git: Git, branch: string, message: Message, text: string): Promise<PendingCommit> {
  const tip = await readBranchTip(git, branch);
  const fileName = `${message.id}.md`;
  if (tip.entries.some((entry) => entry.name === fileName)) {
    throw new Error(`A message with the ID ${message.id} is already on ${branch}. Nothing was sent.`);
  }
  return commitFile(git, tip, fileName, text, message.from);
}
