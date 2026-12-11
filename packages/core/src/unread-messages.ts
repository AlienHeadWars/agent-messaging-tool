import { checkReader } from "./check-reader.js";
import type { Inbox } from "./inbox.js";
import type { MessageStore } from "./message-store.js";
import { readMessages } from "./read-messages.js";

/**
 * Lists the messages to one agent that the agent hasn't read yet, in any session.
 * @param store The store.
 * @param receiver The agent's name.
 * @returns The unread messages, oldest first, and any file the store passed over.
 */
export async function unreadMessages(store: MessageStore, receiver: string): Promise<Inbox> {
  await checkReader(store, receiver);
  return listUnread(store, receiver);
}

/**
 * Lists a receiver's unread messages without checking the receiver, for a caller that
 * already has.
 * @param store The store.
 * @param receiver An agent that has passed `checkReader`.
 * @returns The unread messages, oldest first, and any file the store passed over.
 */
export async function listUnread(store: MessageStore, receiver: string): Promise<Inbox> {
  const inbox = await readMessages(store, receiver);
  const seen = new Set(await store.seen(receiver));
  return { ...inbox, messages: inbox.messages.filter((message) => !seen.has(message.id)) };
}
