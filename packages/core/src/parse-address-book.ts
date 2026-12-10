import { isAgentName } from "./check-agent-name.js";

/** One agent in the address book. */
export interface Agent {
  readonly name: string;
  /** One line on what the agent does. */
  readonly role: string;
}

const NOT_A_LIST = "The address book must be a list of agents, each with a name and a role.";

/**
 * Reads the address book, the store's `agents.json`. An entry that isn't an agent is passed
 * over, so one bad hand edit never stops every send on the store: sending to it is refused
 * as not in the address book.
 * @param text The file's text.
 * @returns The agents in it.
 */
export function parseAddressBook(text: string): Agent[] {
  const entries = readJson(text);
  if (!Array.isArray(entries)) {
    throw new Error(NOT_A_LIST);
  }
  return entries.filter(isAgent).map((entry) => ({ name: entry.name, role: entry.role }));
}

function readJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`The address book isn't valid JSON: ${(error as Error).message}`, { cause: error });
  }
}

function isAgent(entry: unknown): entry is Agent {
  if (typeof entry !== "object" || entry === null) {
    return false;
  }
  const { name, role } = entry as Record<string, unknown>;
  return typeof name === "string" && typeof role === "string" && isAgentName(name);
}
