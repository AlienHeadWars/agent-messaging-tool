import type { PendingCommit } from "./commit-file.js";
import type { Copy } from "./copy.js";

// A push that lost a race inside the store: another push moved the branch, or made it,
// between the store's check and its update. A lock left in the store reads differently
// ("Unable to create"), and isn't a clash.
const LOST_RACE = /cannot lock ref '[^']+': (?:is at [0-9a-f]+ but expected|reference already exists)/;

/**
 * Pushes every commit to its branch in the store in one atomic push, so a message to
 * several receivers lands on all their branches or on none.
 * @param copy The session's copy and its store.
 * @param commits The commits to push.
 * @returns True once they have landed; false when a branch moved since the copy fetched it, or while the store was taking the push.
 */
export async function pushCommits(copy: Copy, commits: readonly PendingCommit[]): Promise<boolean> {
  const refspecs = commits.map((pending) => `${pending.commit}:refs/heads/${pending.branch}`);
  const result = await copy.git.run(["push", "--atomic", "--porcelain", copy.store, ...refspecs]);
  if (result.exitCode === 0) {
    return true;
  }
  // `--porcelain` marks a branch that moved under the push as "[rejected]"; a store that
  // refuses the push itself says "[remote rejected]", which is not a clash and won't clear.
  if (result.stdout.includes("\t[rejected]") || LOST_RACE.test(result.stderr)) {
    return false;
  }
  throw new Error(`git push failed: ${result.stdout.trim()} ${result.stderr.trim()}`);
}
