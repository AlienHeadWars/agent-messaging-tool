import { parseArgs } from "node:util";
import { printable } from "@agent-messaging-tool/core";
import { commands, WAKE, type Request } from "./amt-commands.js";
import type { AmtContext } from "./amt-context.js";

export type { AmtContext } from "./amt-context.js";

const USAGE = `Usage:
  amt agents                               List the address book.
  amt agents add <name> <role>             Add an agent to it.
  amt send --to <names> --subject <text>   Send standard input as a message. Separate names with commas.
  amt inbox                                List your unread messages.
  amt read <id>                            Print a message and mark it read.
  amt listen [--for <minutes>]             Wait for unread mail, list it, and stop. With --for,
                                           stop after that long with exit code 3 if none came.
  amt listen --wake --for <minutes>        For a Claude Code hook: exit 2 to wake the agent for
                                           mail it hasn't been woken for, or when the time is up.

Settings: AMT_STORE or --store, the store's git URL or path. AMT_AS or --as, your name.
`;

const OPTIONS = {
  store: { type: "string" },
  as: { type: "string" },
  to: { type: "string" },
  subject: { type: "string" },
  for: { type: "string" },
  wake: { type: "boolean" },
  help: { type: "boolean" },
} as const;

interface CommandLine {
  readonly help: boolean;
  readonly request: Request;
}

/**
 * Runs one `amt` command line.
 * @param args The arguments after `amt`.
 * @param terminal The terminal, the clock and where the store copies live.
 * @returns The exit code: 0 when it worked, 1 when it couldn't, 2 when the command line made no sense, 3 when `listen` ran out of time.
 * With `--wake`, 2 means wake the agent, so a command line that makes no sense gives 1.
 */
export async function runAmt(args: readonly string[], terminal: AmtContext): Promise<number> {
  // Much of what amt prints was written by another agent or by hand, so all of it goes out printable.
  const context: AmtContext = {
    ...terminal,
    write: (text: string): void => {
      terminal.write(printable(text));
    },
    writeError: (text: string): void => {
      terminal.writeError(printable(text));
    },
  };
  // A hook that can't be read must fail, not wake: a hook runs again after every wake.
  const senseless = args.includes("--wake") ? 1 : WAKE;
  let commandLine: CommandLine;
  try {
    commandLine = readCommandLine(args);
  } catch (error) {
    context.writeError(`${(error as Error).message}\n\n${USAGE}`);
    return senseless;
  }
  if (commandLine.help) {
    context.write(USAGE);
    return 0;
  }
  return runCommand(commandLine.request, context, senseless);
}

// Strict: an option amt doesn't know, or one missing its value, is refused rather than guessed at.
function readCommandLine(args: readonly string[]): CommandLine {
  const { values, positionals } = parseArgs({ args: [...args], options: OPTIONS, allowPositionals: true, strict: true });
  const { help, wake, ...options } = values;
  return { help: help === true, request: { words: positionals, options, wake: wake === true } };
}

async function runCommand(request: Request, context: AmtContext, senseless: number): Promise<number> {
  const command = commands[request.words[0] ?? ""];
  if (command === undefined) {
    context.writeError(USAGE);
    return senseless;
  }
  try {
    return (await command(request, context)) ?? 0;
  } catch (error) {
    context.writeError(`${(error as Error).message}\n`);
    return 1;
  }
}
