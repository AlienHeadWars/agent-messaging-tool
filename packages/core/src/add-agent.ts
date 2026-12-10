import { checkAgentName } from "./check-agent-name.js";
import { checkRole } from "./check-role.js";
import type { MessageStore } from "./message-store.js";
import type { Agent } from "./parse-address-book.js";

/**
 * Adds an agent to the store's address book.
 * @param store The store.
 * @param agent The agent: a name others can send to, and one line on what it does.
 * @returns Nothing, once the address book holds the agent.
 */
export async function addAgent(store: MessageStore, agent: Agent): Promise<void> {
  checkAgentName(agent.name);
  checkRole(agent.role);
  await store.addAgent(agent);
}
