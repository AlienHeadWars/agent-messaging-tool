import type { Agent } from "@agent-messaging-tool/core";
import { commitFile, readBranchTip } from "./commit-file.js";
import type { Copy } from "./copy.js";
import { pushWithRetry } from "./push-with-retry.js";
import { readAddressBook } from "./read-address-book.js";

/**
 * Adds an agent to `agents.json` on the store's `meta` branch, starting both when there are none.
 * @param copy The session's copy and its store.
 * @param agent The agent.
 * @returns Nothing, once the address book holds the agent. It throws when the name is already there.
 */
export async function addAgentToStore(copy: Copy, agent: Agent): Promise<void> {
  await pushWithRetry(
    copy,
    async () => {
      const tip = await readBranchTip(copy.git, "meta");
      const book = tip.commit === "" ? [] : await readAddressBook(copy.git);
      if (book.some((known) => known.name === agent.name)) {
        throw new Error(`${agent.name} is already in the address book.`);
      }
      return [await commitFile(copy.git, tip, "agents.json", `${JSON.stringify([...book, agent], null, 2)}\n`, agent.name)];
    },
    "Couldn't add the agent: the store moved under it 3 times running. Nothing was changed.",
  );
}
