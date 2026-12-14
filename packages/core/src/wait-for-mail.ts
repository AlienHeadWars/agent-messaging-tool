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

/** How often a listener asks the store again: a git store can't tell anyone it has changed. */
export const CHECK_EVERY_MS = 30_000;

// A listener runs for hours, over networks that drop for a moment; it gives up only when
// this many checks in a row have failed.
const MAX_FAILED_CHECKS = 3;

/**
 * Waits until an agent has unread mail. It rings for mail that's unread, not mail that's
 * new, so a message that lands between one ring and the next listen still rings.
 * @param context The store, the clock and the wait.
 * @param reader The agent's name.
 * @param until When to stop waiting, between checks so a check is never cut off. None means never.
 * @param alreadyRung The IDs of unread mail it has rung for before, which alone won't ring again.
 * @returns All the unread mail, or undefined when the time ran out first. It throws the last error when three checks in a row fail.
 */
export async function waitForMail(context: ListenContext, reader: string, until?: Date, alreadyRung: ReadonlySet<string> = new Set()): Promise<Inbox | undefined> {
  await checkReader(context.store, reader);
  const check = checker(context.store, reader);
  for (;;) {
    const inbox = await check();
    if (rings(inbox, alreadyRung)) {
      return inbox;
    }
    const left = timeLeft(context.clock, until);
    if (left <= 0) {
      return undefined;
    }
    await context.wait(Math.min(CHECK_EVERY_MS, left));
  }
}

function rings(inbox: Inbox | undefined, alreadyRung: ReadonlySet<string>): inbox is Inbox {
  return inbox !== undefined && inbox.messages.some((message) => !alreadyRung.has(message.id));
}

function timeLeft(clock: Clock, until: Date | undefined): number {
  return until === undefined ? CHECK_EVERY_MS : until.getTime() - clock.now().getTime();
}

// A check that fails answers nothing, until enough fail in a row to say the store is gone.
function checker(store: MessageStore, reader: string): () => Promise<Inbox | undefined> {
  let failures = 0;
  return async (): Promise<Inbox | undefined> => {
    try {
      const inbox = await listUnread(store, reader);
      failures = 0;
      return inbox;
    } catch (error) {
      failures += 1;
      if (failures === MAX_FAILED_CHECKS) {
        throw error;
      }
      return undefined;
    }
  };
}
