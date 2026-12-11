import { checkAgentName } from "./check-agent-name.js";
import type { MessageStore } from "./message-store.js";

/**
 * Refuses a reader who isn't in the address book, so a mistyped name never reads as an
 * empty inbox.
 * @param store The store.
 * @param reader The agent's name.
 * @returns Nothing: it throws when the name isn't an agent name or isn't in the address book.
 */
export async function checkReader(store: MessageStore, reader: string): Promise<void> {
  checkAgentName(reader);
  const { agents, passedOver } = await store.addressBook();
  if (!agents.some((agent) => agent.name === reader)) {
    const skipped = passedOver.map((entry) => ` It passed over ${entry.where}: ${entry.reason}`);
    throw new Error(`${reader} isn't in the address book, so has no inbox.${skipped.join("")}`);
  }
}
