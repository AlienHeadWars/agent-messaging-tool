import { checkAgentName } from "./check-agent-name.js";

/** One agent in the address book. */
export interface Agent {
  readonly name: string;
  /** One line on what the agent does. */
  readonly role: string;
}

const NOT_A_LIST = "The address book must be a list of agents, each with a name and a role.";

/**
 * Reads the address book, the store's `agents.json`.
 * @param text The file's text.
 * @returns The agents in it.
 */
export function parseAddressBook(text: string): Agent[] {
  const entries = readJson(text);
  if (!Array.isArray(entries)) {
    throw new Error(NOT_A_LIST);
  }
  return entries.map((entry: unknown) => {
    if (!isAgent(entry)) {
      throw new Error(NOT_A_LIST);
    }
    checkAgentName(entry.name);
    return { name: entry.name, role: entry.role };
  });
}

function readJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`The address book isn't valid JSON: ${(error as Error).message}`, { cause: error });
  }
}

function isAgent(entry: unknown): entry is Agent {
  return (
    typeof entry === "object" &&
    entry !== null &&
    typeof (entry as Record<string, unknown>)["name"] === "string" &&
    typeof (entry as Record<string, unknown>)["role"] === "string"
  );
}
