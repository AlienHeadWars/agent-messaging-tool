import { checkAgentName, isAgentName } from "./check-agent-name.js";
import type { PassedOver } from "./inbox.js";

/** One agent in the address book. */
export interface Agent {
  readonly name: string;
  /** One line on what the agent does. */
  readonly role: string;
}

/** What reading the address book gives back: the agents, and any entry it had to pass over. */
export interface AddressBook {
  readonly agents: readonly Agent[];
  readonly passedOver: readonly PassedOver[];
}

const NOT_A_LIST = "The address book must be a list of agents, each with a name and a role.";
const NOT_AN_AGENT = "This is not an agent: it needs a name and a role.";

/**
 * Reads the address book, the store's `agents.json`. An entry that isn't an agent is passed
 * over and named, so one bad hand edit never stops every send on the store: sending to it is
 * refused as not in the address book.
 * @param text The file's text.
 * @returns The agents in it, and the entries passed over.
 */
export function parseAddressBook(text: string): AddressBook {
  const agents: Agent[] = [];
  const passedOver: PassedOver[] = [];
  for (const [index, entry] of readAddressBookEntries(text).entries()) {
    try {
      agents.push(readAgent(entry));
    } catch (error) {
      passedOver.push({ where: whereIs(entry, index), reason: (error as Error).message });
    }
  }
  return { agents, passedOver };
}

/**
 * Reads the address book's entries as they are, good or bad.
 * @param text The file's text.
 * @returns Each entry. It throws when the file isn't a JSON list.
 */
export function readAddressBookEntries(text: string): unknown[] {
  const entries = readJson(text);
  if (!Array.isArray(entries)) {
    throw new Error(NOT_A_LIST);
  }
  return entries;
}

function readJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`The address book isn't valid JSON: ${(error as Error).message}`, { cause: error });
  }
}

function readAgent(entry: unknown): Agent {
  const { name, role } = fieldsOf(entry);
  if (typeof name !== "string" || typeof role !== "string") {
    throw new Error(NOT_AN_AGENT);
  }
  checkAgentName(name);
  return { name, role };
}

// An entry broken for some other reason is named, so an agent told they aren't in the book
// can find their own entry. A bad name isn't repeated here: the reason already quotes it.
function whereIs(entry: unknown, index: number): string {
  const { name } = fieldsOf(entry);
  return typeof name === "string" && isAgentName(name) ? `entry ${index + 1} (${name})` : `entry ${index + 1}`;
}

function fieldsOf(entry: unknown): Record<string, unknown> {
  return typeof entry === "object" && entry !== null ? (entry as Record<string, unknown>) : {};
}
