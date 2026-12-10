import type { Inbox } from "./inbox.js";
import type { Message } from "./message.js";
import type { Agent } from "./parse-address-book.js";

/**
 * Where messages are kept. `core` speaks only to this interface, so nothing outside a
 * store's own package knows how it keeps them; `git-store` is the first.
 *
 * Each method arrives with the slice that first calls it. The design lists the rest.
 */
export interface MessageStore {
  /**
   * Delivers a message to every receiver it names, or to none.
   * @param message A message that has passed `checkMessage`.
   * @returns Nothing, once it has landed for every receiver. It throws if it can't, and then nothing has landed.
   */
  deliver(message: Message): Promise<void>;
  /**
   * Every message in the store addressed to one agent. A file it can't read is passed over
   * and named, so one bad file never hides the rest.
   * @param receiver The agent's name.
   * @returns The messages, in no set order (`readMessages` orders them), and any file passed over.
   */
  messagesFor(receiver: string): Promise<Inbox>;
  /**
   * Reads the address book.
   * @returns Every agent in it. It throws when the store has no address book.
   */
  addressBook(): Promise<Agent[]>;
}
