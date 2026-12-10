import type { Message } from "./message.js";
import type { MessageStore } from "./message-store.js";

/**
 * Reads every message in the store addressed to one agent.
 * @param store The store.
 * @param receiver The agent's name.
 * @returns The messages, oldest first.
 */
export async function readMessages(store: MessageStore, receiver: string): Promise<Message[]> {
  const messages = await store.messagesFor(receiver);
  return messages.sort((first, second) => first.id.localeCompare(second.id));
}
