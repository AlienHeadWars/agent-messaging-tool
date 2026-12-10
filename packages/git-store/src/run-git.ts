import type { Git } from "./git.js";

/**
 * Runs one git command that is expected to succeed.
 * @param git The repository to run it in.
 * @param args The command's arguments.
 * @param input Text for the command's standard input.
 * @returns What the command printed.
 */
export async function runGit(git: Git, args: readonly string[], input?: string): Promise<string> {
  const result = await git.run(args, input);
  if (result.exitCode !== 0) {
    throw new Error(`git ${args.join(" ")} failed: ${result.stderr.trim()}`);
  }
  return result.stdout;
}
