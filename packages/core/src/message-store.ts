import type { Inbox } from "./inbox.js";
import type { Message } from "./message.js";
import type { AddressBook, Agent } from "./parse-address-book.js";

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
   * Reads the address book. An entry that isn't an agent is passed over and named.
   * @returns Every agent in it, and any entry passed over. It throws when the store has no address book.
   */
  addressBook(): Promise<AddressBook>;
  /**
   * Adds an agent to the address book, starting one when the store has none. Every other entry
   * is kept as it is, even one that isn't an agent.
   * @param agent An agent that has passed `addAgent`'s checks.
   * @returns Nothing, once the address book holds it. It throws when the name is already there.
   */
  addAgent(agent: Agent): Promise<void>;
  /**
   * The IDs of the messages an agent has read, in any session.
   * @param agent The agent's name.
   * @returns The IDs, in no set order.
   */
  seen(agent: string): Promise<string[]>;
  /**
   * Records that an agent has read a message. Marking one twice is no change.
   * @param agent The agent's name.
   * @param id The message's ID.
   * @returns Nothing, once every session will see it as read.
   */
  markSeen(agent: string, id: string): Promise<void>;
}
