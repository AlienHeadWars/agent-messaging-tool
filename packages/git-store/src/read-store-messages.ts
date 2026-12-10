import { parseMessage, type Inbox, type Message, type PassedOver } from "@agent-messaging-tool/core";
import type { Copy } from "./copy.js";
import { parseDayBranch } from "./day-branch.js";
import { readTree } from "./read-tree.js";
import { runGit } from "./run-git.js";
import { storeRef } from "./store-ref.js";
import { updateCopy } from "./update-copy.js";

/**
 * Reads every message in the store addressed to one agent, from every day branch to it.
 * @param copy The session's copy and its store.
 * @param receiver The agent's name.
 * @returns The messages, in no set order, and each file passed over, named by branch and file.
 */
export async function readStoreMessages(copy: Copy, receiver: string): Promise<Inbox> {
  await updateCopy(copy);
  const listing = await runGit(copy.git, ["for-each-ref", "--format=%(refname:lstrip=2)", storeRef("day/")]);
  const branches = listing.split("\n").filter((branch) => parseDayBranch(branch)?.receiver === receiver);
  const messages: Message[] = [];
  const passedOver: PassedOver[] = [];
  for (const branch of branches) {
    for (const entry of await readTree(copy.git, storeRef(branch))) {
      const text = await runGit(copy.git, ["cat-file", "blob", entry.object]);
      try {
        messages.push(parseMessage(text));
      } catch (error) {
        passedOver.push({ where: `${branch}/${entry.name}`, reason: (error as Error).message });
      }
    }
  }
  return { messages, passedOver };
}
