import { formatMessage, messageDay, type Message } from "@agent-messaging-tool/core";
import { commitMessage, type PendingCommit } from "./commit-message.js";
import type { Copy } from "./copy.js";
import { dayBranch } from "./day-branch.js";
import { pushCommits } from "./push-commits.js";
import { updateCopy } from "./update-copy.js";

// Another session under the same name can push to the same branch between our fetch and
// our push. Each retry fetches again; a store that keeps moving is reported, not chased.
const MAX_ATTEMPTS = 3;

/**
 * Delivers a message: one commit on each receiver's day branch, pushed together.
 * @param copy The session's copy and its store.
 * @param message The message.
 * @returns Nothing, once every receiver's branch holds it.
 */
export async function deliverMessage(copy: Copy, message: Message): Promise<void> {
  const text = formatMessage(message);
  const day = messageDay(message.id);
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    await updateCopy(copy);
    const commits: PendingCommit[] = [];
    for (const receiver of message.to) {
      commits.push(await commitMessage(copy.git, dayBranch(day, receiver, message.from), message, text));
    }
    if (await pushCommits(copy, commits)) {
      return;
    }
  }
  throw new Error(`Couldn't send: the store moved under this send ${MAX_ATTEMPTS} times running. Nothing was sent.`);
}
