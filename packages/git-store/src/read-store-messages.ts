import { parseMessage, type Inbox, type Message, type PassedOver } from "@agent-messaging-tool/core";
import type { Copy } from "./copy.js";
import { parseDayBranch } from "./day-branch.js";
import type { Git } from "./git.js";
import { readTree, type TreeEntry } from "./read-tree.js";
import { runGit } from "./run-git.js";
import { storeRef } from "./store-ref.js";
import { updateCopy } from "./update-copy.js";

interface Reading {
  readonly messages: Message[];
  readonly passedOver: PassedOver[];
}

/**
 * Reads every message in the store addressed to one agent, from every day branch to it.
 * @param copy The session's copy and its store.
 * @param receiver The agent's name.
 * @returns The messages, in no set order, and each entry passed over, named by branch and name.
 */
export async function readStoreMessages(copy: Copy, receiver: string): Promise<Inbox> {
  await updateCopy(copy);
  const listing = await runGit(copy.git, ["for-each-ref", "--format=%(refname:lstrip=2)", storeRef("day/")]);
  const branches = listing.split("\n").filter((branch) => parseDayBranch(branch)?.receiver === receiver);
  const reading: Reading = { messages: [], passedOver: [] };
  for (const branch of branches) {
    for (const entry of await readTree(copy.git, storeRef(branch))) {
      await readEntry(copy.git, `${branch}/${entry.name}`, entry, reading);
    }
  }
  return reading;
}

// A store fault, such as cat-file failing on a file, still stops the read: only an entry
// that isn't a message is passed over.
async function readEntry(git: Git, where: string, entry: TreeEntry, reading: Reading): Promise<void> {
  if (entry.type !== "blob") {
    reading.passedOver.push({ where, reason: "This is not a file." });
    return;
  }
  const text = await runGit(git, ["cat-file", "blob", entry.object]);
  try {
    reading.messages.push(parseMessage(text));
  } catch (error) {
    reading.passedOver.push({ where, reason: (error as Error).message });
  }
}
