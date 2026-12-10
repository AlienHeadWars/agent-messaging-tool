import type { PendingCommit } from "./commit-message.js";
import type { Copy } from "./copy.js";

/**
 * Pushes every commit to its branch in the store in one atomic push, so a message to
 * several receivers lands on all their branches or on none.
 * @param copy The session's copy and its store.
 * @param commits The commits to push.
 * @returns True once they have landed; false when a branch moved since the copy fetched it.
 */
export async function pushCommits(copy: Copy, commits: readonly PendingCommit[]): Promise<boolean> {
  const refspecs = commits.map((pending) => `${pending.commit}:refs/heads/${pending.branch}`);
  const result = await copy.git.run(["push", "--atomic", "--porcelain", copy.store, ...refspecs]);
  if (result.exitCode === 0) {
    return true;
  }
  // `--porcelain` marks a branch that moved under the push as "[rejected]"; a store that
  // refuses the push itself says "[remote rejected]", which is not a clash and won't clear.
  if (result.stdout.includes("\t[rejected]")) {
    return false;
  }
  throw new Error(`git push failed: ${result.stdout.trim()} ${result.stderr.trim()}`);
}
