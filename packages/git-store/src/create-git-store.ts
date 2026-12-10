import type { Agent, Inbox, Message, MessageStore } from "@agent-messaging-tool/core";
import type { Copy } from "./copy.js";
import { deliverMessage } from "./deliver-message.js";
import { readAddressBook } from "./read-address-book.js";
import { readStoreMessages } from "./read-store-messages.js";
import { updateCopy } from "./update-copy.js";

/**
 * Makes a `MessageStore` kept in a git repository, worked on through a session's own copy.
 * @param copy The session's copy, a bare repository, and the store's URL or path.
 * @returns The store.
 */
export function createGitStore(copy: Copy): MessageStore {
  return {
    deliver: (message: Message): Promise<void> => deliverMessage(copy, message),
    messagesFor: (receiver: string): Promise<Inbox> => readStoreMessages(copy, receiver),
    addressBook: async (): Promise<Agent[]> => {
      await updateCopy(copy);
      return readAddressBook(copy.git);
    },
  };
}
