import { parseAddressBook, readAddressBookEntries, type Agent } from "./parse-address-book.js";

/**
 * Adds an agent to the end of the address book. Every other entry is written back as it was
 * read, even one that isn't an agent, so adding never loses a hand edit.
 * @param text The address book's text.
 * @param agent An agent that has passed `addAgent`'s checks.
 * @returns The new text. It throws when the name is already there.
 */
export function addToAddressBook(text: string, agent: Agent): string {
  if (parseAddressBook(text).agents.some((known) => known.name === agent.name)) {
    throw new Error(`${agent.name} is already in the address book.`);
  }
  return `${JSON.stringify([...readAddressBookEntries(text), agent], null, 2)}\n`;
}
