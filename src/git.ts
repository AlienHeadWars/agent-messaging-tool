/** What a git command printed, and how it ended. */
export interface GitResult {
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
}

/**
 * Runs git in one repository. Every function that touches git takes one of these,
 * so the tests can run the same code against a repository in a temporary folder.
 */
export interface Git {
  /**
   * Runs one git command.
   * @param args The command's arguments, never a shell string.
   * @param input Text for the command's standard input.
   * @returns How the command ended. A failing command is a result, not a throw.
   */
  run(args: readonly string[], input?: string): Promise<GitResult>;
}
