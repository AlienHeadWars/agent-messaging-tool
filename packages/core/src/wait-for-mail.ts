import { checkReader } from "./check-reader.js";
import type { Clock } from "./clock.js";
import type { Inbox } from "./inbox.js";
import type { MessageStore } from "./message-store.js";
import { listUnread } from "./unread-messages.js";
import type { Wait } from "./wait.js";

/** Where a listener waits: the store, the time, and a way to wait. */
export interface ListenContext {
  readonly store: MessageStore;
  readonly clock: Clock;
  readonly wait: Wait;
}

// A git store can't tell anyone it has changed, so a listener asks it again this often.
const CHECK_EVERY_MS = 30_000;

/**
 * Waits until an agent has unread mail. It rings for mail that's unread, not mail that's
 * new, so a message that lands between one ring and the next listen still rings.
 * @param context The store, the clock and the wait.
 * @param reader The agent's name.
 * @param until When to stop waiting, between checks so a check is never cut off. None means never.
 * @returns The unread mail, or undefined when the time ran out first.
 */
export async function waitForMail(context: ListenContext, reader: string, until?: Date): Promise<Inbox | undefined> {
  await checkReader(context.store, reader);
  for (;;) {
    const inbox = await listUnread(context.store, reader);
    if (inbox.messages.length > 0) {
      return inbox;
    }
    const left = until === undefined ? CHECK_EVERY_MS : until.getTime() - context.clock.now().getTime();
    if (left <= 0) {
      return undefined;
    }
    await context.wait(Math.min(CHECK_EVERY_MS, left));
  }
}
