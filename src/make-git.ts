import { execFile } from "node:child_process";
import type { Git, GitResult } from "./git.js";

// Messages are small, but a store's listing can grow over a week of chatter.
const MAX_OUTPUT_BYTES = 64 * 1024 * 1024;

/**
 * Makes the real `Git`, which runs the git program against one repository.
 * @param gitDirectory The repository's git directory, such as a bare repository's folder.
 * @param program The git program to run, usually `git`.
 * @returns A `Git` for that repository.
 */
export function makeGit(gitDirectory: string, program: string): Git {
  return {
    run: (args: readonly string[], input?: string): Promise<GitResult> =>
      new Promise((resolve, reject) => {
        const child = execFile(
          program,
          ["--git-dir", gitDirectory, ...args],
          { encoding: "utf8", maxBuffer: MAX_OUTPUT_BYTES },
          (error, stdout, stderr) => {
            if (error !== null && typeof error.code !== "number") {
              reject(new Error(`Could not run ${program}: ${error.message}`));
              return;
            }
            resolve({ exitCode: error === null ? 0 : Number(error.code), stdout, stderr });
          },
        );
        // A command that exits without reading its input breaks the pipe. Its exit code
        // already says how it ended, so the failed write adds nothing.
        child.stdin?.on("error", ignore);
        child.stdin?.end(input ?? "");
      }),
  };
}

function ignore(): void {
  // Deliberately empty: see where it is used.
}
