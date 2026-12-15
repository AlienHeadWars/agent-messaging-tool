import type { AddressBook } from "./parse-address-book.js";

/**
 * Writes the address book as text: each agent and what they do, a line each, then each entry
 * the store passed over and why.
 * @param book The address book.
 * @returns The text, ending in a newline.
 */
export function formatAddressBook({ agents, passedOver }: AddressBook): string {
  const lines = agents.map((agent) => `${agent.name}: ${agent.role}`);
  for (const skipped of passedOver) {
    lines.push(`Passed over ${skipped.where}: ${skipped.reason}`);
  }
  return `${lines.join("\n")}\n`;
}
