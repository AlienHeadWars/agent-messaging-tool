import type { PendingCommit } from "./commit-file.js";
import type { Copy } from "./copy.js";
import { pushCommits } from "./push-commits.js";
import { updateCopy } from "./update-copy.js";

// Another session can push to the same branch between our fetch and our push. Each retry
// fetches again; a store that keeps moving is reported, not chased.
const MAX_ATTEMPTS = 3;

/**
 * Brings the copy up to date, makes the commits, and pushes them together, starting again
 * from a fresh fetch when a branch moved under the push.
 * @param copy The session's copy and its store.
 * @param makeCommits Makes the commits from the copy as just fetched. None means nothing to push.
 * @param gaveUp The error's message when the store moved under every attempt.
 * @returns Nothing, once the commits have landed.
 */
export async function pushWithRetry(copy: Copy, makeCommits: () => Promise<PendingCommit[]>, gaveUp: string): Promise<void> {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    await updateCopy(copy);
    const commits = await makeCommits();
    if (commits.length === 0 || (await pushCommits(copy, commits))) {
      return;
    }
  }
  throw new Error(gaveUp);
}
