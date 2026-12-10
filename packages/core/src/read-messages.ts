import type { Inbox } from "./inbox.js";
import type { MessageStore } from "./message-store.js";

/**
 * Reads every message in the store addressed to one agent.
 * @param store The store.
 * @param receiver The agent's name.
 * @returns The messages, oldest first, and any file the store passed over.
 */
export async function readMessages(store: MessageStore, receiver: string): Promise<Inbox> {
  const inbox = await store.messagesFor(receiver);
  return { ...inbox, messages: [...inbox.messages].sort((first, second) => first.id.localeCompare(second.id)) };
}
