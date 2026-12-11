import { checkReader } from "./check-reader.js";
import type { Message } from "./message.js";
import type { MessageStore } from "./message-store.js";
import { readMessages } from "./read-messages.js";

/**
 * Reads one message and marks it read for the receiver, in every session.
 * @param store The store.
 * @param receiver The agent reading it.
 * @param id The message's ID.
 * @returns The message.
 */
export async function readMessage(store: MessageStore, receiver: string, id: string): Promise<Message> {
  await checkReader(store, receiver);
  const { messages } = await readMessages(store, receiver);
  const message = messages.find((candidate) => candidate.id === id);
  if (message === undefined) {
    throw new Error(`No message ${id} for ${receiver}.`);
  }
  await store.markSeen(receiver, id);
  return message;
}
