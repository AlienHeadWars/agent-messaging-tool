import { checkReceivers } from "./check-receivers.js";
import type { Clock } from "./clock.js";
import { commitMessage, type PendingCommit } from "./commit-message.js";
import type { Copy } from "./copy.js";
import { dayBranch } from "./day-branch.js";
import { formatMessage } from "./format-message.js";
import type { Message } from "./message.js";
import { makeMessageId } from "./message-id.js";
import { pushCommits } from "./push-commits.js";
import { readAddressBook } from "./read-address-book.js";
import { updateCopy } from "./update-copy.js";

/** What a sender writes: everything in a message but its ID. */
export type Draft = Omit<Message, "id">;

/** Where a send happens: the session's copy, its store, and the time. */
export interface SendContext extends Copy {
  readonly clock: Clock;
}

// Another session under the same name can push to the same branch between our fetch and
// our push. Each retry fetches again; a store that keeps moving is reported, not chased.
const MAX_ATTEMPTS = 3;

/**
 * Sends a message: one commit on each receiver's day branch, pushed together.
 * @param context The session's copy, its store, and the clock.
 * @param draft The message to send.
 * @returns The message as sent, with its ID.
 */
export async function sendMessage(context: SendContext, draft: Draft): Promise<Message> {
  const sentAt = context.clock.now();
  const message: Message = { id: makeMessageId(sentAt, draft.from, draft.subject), ...draft };
  // Formatting checks the message itself, so a bad one is refused before the store is touched.
  const text = formatMessage(message);
  await updateCopy(context);
  checkReceivers(await readAddressBook(context.git), message.to);
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const commits: PendingCommit[] = [];
    for (const receiver of message.to) {
      commits.push(await commitMessage(context.git, dayBranch(sentAt, receiver, message.from), message, text));
    }
    if (await pushCommits(context, commits)) {
      return message;
    }
    await updateCopy(context);
  }
  throw new Error(`Couldn't send: the store moved under this send ${MAX_ATTEMPTS} times running. Nothing was sent.`);
}
