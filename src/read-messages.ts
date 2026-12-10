import type { Copy } from "./copy.js";
import { parseDayBranch } from "./day-branch.js";
import type { Message } from "./message.js";
import { parseMessage } from "./parse-message.js";
import { readTree } from "./read-tree.js";
import { runGit } from "./run-git.js";
import { storeRef } from "./store-ref.js";
import { updateCopy } from "./update-copy.js";

/**
 * Reads every message in the store addressed to one agent.
 * @param copy The session's copy and its store.
 * @param receiver The agent's name.
 * @returns The messages, oldest first.
 */
export async function readMessages(copy: Copy, receiver: string): Promise<Message[]> {
  await updateCopy(copy);
  const listing = await runGit(copy.git, ["for-each-ref", "--format=%(refname:lstrip=2)", storeRef("day/")]);
  const branches = listing.split("\n").filter((branch) => parseDayBranch(branch)?.receiver === receiver);
  const messages: Message[] = [];
  for (const branch of branches) {
    for (const entry of await readTree(copy.git, storeRef(branch))) {
      messages.push(parseMessage(await runGit(copy.git, ["cat-file", "blob", entry.object])));
    }
  }
  return messages.sort((first, second) => first.id.localeCompare(second.id));
}
