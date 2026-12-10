import { formatMessage, messageDay, type Message } from "@agent-messaging-tool/core";
import type { PendingCommit } from "./commit-file.js";
import { commitMessage } from "./commit-message.js";
import type { Copy } from "./copy.js";
import { dayBranch } from "./day-branch.js";
import { pushWithRetry } from "./push-with-retry.js";

/**
 * Delivers a message: one commit on each receiver's day branch, pushed together.
 * @param copy The session's copy and its store.
 * @param message The message.
 * @returns Nothing, once every receiver's branch holds it.
 */
export async function deliverMessage(copy: Copy, message: Message): Promise<void> {
  const text = formatMessage(message);
  const day = messageDay(message.id);
  const makeCommits = async (): Promise<PendingCommit[]> => {
    const commits: PendingCommit[] = [];
    for (const receiver of message.to) {
      commits.push(await commitMessage(copy.git, dayBranch(day, receiver, message.from), message, text));
    }
    return commits;
  };
  await pushWithRetry(copy, makeCommits, "Couldn't send: the store moved under this send 3 times running. Nothing was sent.");
}
