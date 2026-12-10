import type { Git } from "./git.js";

/**
 * A session's own copy of the store: git's database with no files checked out.
 * Sending and reading work in it; the store is only fetched from and pushed to.
 */
export interface Copy {
  /** Runs git in the copy, a bare repository. */
  readonly git: Git;
  /** The store: any git repository's URL or path. */
  readonly store: string;
}
