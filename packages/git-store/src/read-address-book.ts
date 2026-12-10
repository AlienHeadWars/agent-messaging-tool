import type { Git } from "./git.js";
import { runGit } from "./run-git.js";
import { storeRef } from "./store-ref.js";

/**
 * Reads the address book's text from the copy's last fetch of the store's `meta` branch.
 * @param git The session's copy.
 * @returns The text of `agents.json`.
 */
export async function readAddressBookText(git: Git): Promise<string> {
  const meta = storeRef("meta");
  const found = await runGit(git, ["for-each-ref", "--format=%(objectname)", meta]);
  if (found === "") {
    throw new Error("The store has no address book: add agents.json to its meta branch.");
  }
  return runGit(git, ["show", `${meta}:agents.json`]);
}
