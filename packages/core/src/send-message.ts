import { checkMessage } from "./check-message.js";
import { checkReceivers } from "./check-receivers.js";
import type { Clock } from "./clock.js";
import type { Message } from "./message.js";
import { makeMessageId } from "./message-id.js";
import type { MessageStore } from "./message-store.js";

/** What a sender writes: everything in a message but its ID. */
export type Draft = Omit<Message, "id">;

/** Where a send happens: the store, and the time. */
export interface SendContext {
  readonly store: MessageStore;
  readonly clock: Clock;
}

/**
 * Sends a message: checks it, checks every receiver is in the address book, then delivers it.
 * @param context The store and the clock.
 * @param draft The message to send.
 * @returns The message as sent, with its ID.
 */
export async function sendMessage(context: SendContext, draft: Draft): Promise<Message> {
  const message: Message = { id: makeMessageId(context.clock.now(), draft.from, draft.subject), ...draft };
  // Checked before the store is asked anything, so a bad message never touches it.
  checkMessage(message);
  checkReceivers((await context.store.addressBook()).agents, message.to);
  await context.store.deliver(message);
  return message;
}
