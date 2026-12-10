import type { Agent } from "./parse-address-book.js";

/**
 * Refuses a send to any name that isn't in the address book, so a typo never lands
 * on a branch nobody listens to.
 * @param addressBook The agents in the address book.
 * @param receivers The names the message is to.
 * @returns Nothing: it throws, naming every unknown receiver, when there are any.
 */
export function checkReceivers(addressBook: readonly Agent[], receivers: readonly string[]): void {
  const known = new Set(addressBook.map((agent) => agent.name));
  const unknown = receivers.filter((name) => !known.has(name));
  if (unknown.length > 0) {
    throw new Error(`Not in the address book: ${unknown.join(", ")}. Nothing was sent.`);
  }
}
