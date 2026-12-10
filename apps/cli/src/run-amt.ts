import { parseArgs } from "node:util";
import { commands, type Request } from "./amt-commands.js";
import type { AmtContext } from "./amt-context.js";

export type { AmtContext } from "./amt-context.js";

const USAGE = `Usage:
  amt agents                               List the address book.
  amt agents add <name> <role>             Add an agent to it.
  amt send --to <names> --subject <text>   Send standard input as a message. Separate names with commas.
  amt inbox                                List your unread messages.
  amt read <id>                            Print a message and mark it read.

Settings: AMT_STORE or --store, the store's git URL or path. AMT_AS or --as, your name.
`;

const OPTIONS = {
  store: { type: "string" },
  as: { type: "string" },
  to: { type: "string" },
  subject: { type: "string" },
  help: { type: "boolean" },
} as const;

/**
 * Runs one `amt` command line.
 * @param args The arguments after `amt`.
 * @param context The terminal, the clock and where the store copies live.
 * @returns The exit code: 0 when it worked, 1 when it couldn't, 2 when the command line made no sense.
 */
export async function runAmt(args: readonly string[], context: AmtContext): Promise<number> {
  const parsed = parseArgs({ args: [...args], options: OPTIONS, allowPositionals: true, strict: false });
  const [name = ""] = parsed.positionals;
  if (parsed.values.help === true) {
    context.write(USAGE);
    return 0;
  }
  const command = commands[name];
  if (command === undefined) {
    context.writeError(USAGE);
    return 2;
  }
  const request: Request = { words: parsed.positionals, options: parsed.values as Record<string, string | undefined> };
  try {
    await command(request, context);
    return 0;
  } catch (error) {
    context.writeError(`${(error as Error).message}\n`);
    return 1;
  }
}
