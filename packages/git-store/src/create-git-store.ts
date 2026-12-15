import { parseAddressBook, type AddressBook, type Agent, type Inbox, type Message, type MessageStore } from "@agent-messaging-tool/core";
import type { Copy } from "./copy.js";
import { addAgentToStore } from "./add-agent-to-store.js";
import { checkStoreUrl } from "./check-store-url.js";
import { deliverMessage } from "./deliver-message.js";
import { readAddressBookText } from "./read-address-book.js";
import { markSeen, readSeen } from "./read-state.js";
import { readStoreMessages } from "./read-store-messages.js";
import { updateCopy } from "./update-copy.js";

/**
 * Makes a `MessageStore` kept in a git repository, worked on through a session's own copy.
 * @param copy The session's copy, a bare repository, and the store's URL or path.
 * @returns The store.
 */
export function createGitStore(copy: Copy): MessageStore {
  checkStoreUrl(copy.store);
  return {
    deliver: (message: Message): Promise<void> => deliverMessage(copy, message),
    messagesFor: (receiver: string): Promise<Inbox> => readStoreMessages(copy, receiver),
    addressBook: async (): Promise<AddressBook> => {
      await updateCopy(copy);
      return parseAddressBook(await readAddressBookText(copy.git));
    },
    addAgent: (agent: Agent): Promise<void> => addAgentToStore(copy, agent),
    seen: (agent: string): Promise<string[]> => readSeen(copy, agent),
    markSeen: (agent: string, id: string): Promise<void> => markSeen(copy, agent, id),
  };
}
