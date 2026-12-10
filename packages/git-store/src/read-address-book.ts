import { parseAddressBook, type Agent } from "@agent-messaging-tool/core";
import type { Git } from "./git.js";
import { runGit } from "./run-git.js";
import { storeRef } from "./store-ref.js";

/**
 * Reads the address book from the copy's last fetch of the store's `meta` branch.
 * @param git The session's copy.
 * @returns The agents in the address book.
 */
export async function readAddressBook(git: Git): Promise<Agent[]> {
  const meta = storeRef("meta");
  const found = await runGit(git, ["for-each-ref", "--format=%(objectname)", meta]);
  if (found === "") {
    throw new Error("The store has no address book: add agents.json to its meta branch.");
  }
  return parseAddressBook(await runGit(git, ["show", `${meta}:agents.json`]));
}
