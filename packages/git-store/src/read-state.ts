import { commitFile, readBranchTip } from "./commit-file.js";
import type { Copy } from "./copy.js";
import { pushWithRetry } from "./push-with-retry.js";
import { updateCopy } from "./update-copy.js";

// Each agent's read state is a branch of empty files named by message ID: marking one adds
// a file, so two sessions marking at once never have a file to merge.
function seenBranch(agent: string): string {
  return `seen/${agent}`;
}

/**
 * Lists the messages an agent has read.
 * @param copy The session's copy and its store.
 * @param agent The agent's name.
 * @returns The IDs.
 */
export async function readSeen(copy: Copy, agent: string): Promise<string[]> {
  await updateCopy(copy);
  return (await readBranchTip(copy.git, seenBranch(agent))).entries.map((entry) => entry.name);
}

/**
 * Records that an agent has read a message. Marking one twice pushes nothing.
 * @param copy The session's copy and its store.
 * @param agent The agent's name.
 * @param id The message's ID.
 * @returns Nothing, once the store holds it.
 */
export async function markSeen(copy: Copy, agent: string, id: string): Promise<void> {
  await pushWithRetry(
    copy,
    async () => {
      const tip = await readBranchTip(copy.git, seenBranch(agent));
      return tip.entries.some((entry) => entry.name === id) ? [] : [await commitFile(copy.git, tip, id, "", agent)];
    },
    "Couldn't mark the message read: the store moved under it 3 times running.",
  );
}
