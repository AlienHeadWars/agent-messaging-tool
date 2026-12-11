import type { Copy } from "./copy.js";
import { runGit } from "./run-git.js";

// The store's branches land under their own prefix, so nothing in the copy is ever
// mistaken for a branch of its own.
const STORE_BRANCHES = "+refs/heads/*:refs/store/*";

// Sessions of one agent share a copy, so one session's git can hold a lock the next one
// needs. Such a lock lasts a moment; one left by a crash never clears, so after the last
// attempt git's own message, which names the lock, is reported.
const LOCKED = /cannot lock ref|could not lock config file/;
const MAX_ATTEMPTS = 3;

// A fetch that stalls would otherwise hang until something kills it, and a killed fetch can
// leave a lock behind. Below 1000 bytes a second for 30 seconds, git gives up and says so.
const STALLED = [
  ["http.lowSpeedLimit", "1000"],
  ["http.lowSpeedTime", "30"],
] as const;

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
  await retryWhileLocked(() => makeAndFetch(copy));
}

async function retryWhileLocked(action: () => Promise<void>): Promise<void> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await action();
      return;
    } catch (error) {
      if (attempt === MAX_ATTEMPTS || !LOCKED.test((error as Error).message)) {
        throw error;
      }
    }
  }
}

async function makeAndFetch(copy: Copy): Promise<void> {
  // Making a copy that's there already rewrites its config, which every session of the
  // agent would then wait on, so it's only made when it's missing.
  if ((await copy.git.run(["rev-parse", "--git-dir"])).exitCode !== 0) {
    await runGit(copy.git, ["init", "--bare", "--quiet"]);
    for (const [key, value] of STALLED) {
      await runGit(copy.git, ["config", key, value]);
    }
  }
  await runGit(copy.git, ["fetch", "--quiet", "--prune", "--no-tags", copy.store, STORE_BRANCHES]);
}
