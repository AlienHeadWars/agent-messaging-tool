import type { Copy } from "./copy.js";
import { runGit } from "./run-git.js";

// The store's branches land under their own prefix, so nothing in the copy is ever
// mistaken for a branch of its own.
const STORE_BRANCHES = "+refs/heads/*:refs/store/*";

/**
 * Makes the copy if it isn't there yet, then brings it up to date with the store.
 * @param copy The session's copy and its store.
 * @returns Nothing, once the copy matches the store.
 */
export async function updateCopy(copy: Copy): Promise<void> {
  // The store's address goes to git as an argument, where a leading "-" makes it an option,
  // such as one that runs a program. Every push follows an update, so this guards both.
  if (copy.store.startsWith("-")) {
    throw new Error(`The store "${copy.store}" can't start with "-".`);
  }
  await runGit(copy.git, ["init", "--bare", "--quiet"]);
  await runGit(copy.git, ["fetch", "--quiet", "--prune", "--no-tags", copy.store, STORE_BRANCHES]);
}
