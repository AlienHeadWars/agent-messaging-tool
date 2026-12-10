import type { Git } from "./git.js";
import { runGit } from "./run-git.js";

/** One entry in a commit's tree, as `git ls-tree -z` lists it. */
export interface TreeEntry {
  /** The file's name. */
  readonly name: string;
  /** What git holds there: `blob` for a file, `tree` for a folder, `commit` for a submodule. */
  readonly type: string;
  /** The object's ID. */
  readonly object: string;
  /** The whole line, ready to hand back to `git mktree -z`. */
  readonly line: string;
}

/**
 * Lists the files at the top of a commit's tree.
 * @param git The repository.
 * @param commit The commit, or a ref to it.
 * @returns Its entries.
 */
export async function readTree(git: Git, commit: string): Promise<TreeEntry[]> {
  const listing = await runGit(git, ["ls-tree", "-z", commit]);
  return listing
    .split("\0")
    .filter((line) => line !== "")
    .map((line) => {
      // Each line is "<mode> <type> <object>\t<name>", and only the name can hold spaces.
      const tab = line.indexOf("\t");
      const objectStart = line.lastIndexOf(" ", tab) + 1;
      return { name: line.slice(tab + 1), type: line.slice(line.indexOf(" ") + 1, objectStart - 1), object: line.slice(objectStart, tab), line };
    });
}
