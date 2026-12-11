import { createHash } from "node:crypto";
import { join } from "node:path";
import { addAgent, formatMessage, readMessage, sendMessage, unreadMessages, type MessageStore } from "@agent-messaging-tool/core";
import { createGitStore, makeGit } from "@agent-messaging-tool/git-store";
import type { AmtContext } from "./amt-context.js";

/** A command line, read: the words, and the options given. */
export interface Request {
  readonly words: readonly string[];
  readonly options: Readonly<Record<string, string | undefined>>;
}

/** One of `amt`'s commands. */
export type Command = (request: Request, context: AmtContext) => Promise<void>;

function need(value: string | undefined, missing: string): string {
  if (value === undefined) {
    throw new Error(missing);
  }
  return value;
}

function openStore(request: Request, context: AmtContext): MessageStore {
  const store = need(request.options["store"] ?? context.env["AMT_STORE"], "Say which store: set AMT_STORE or pass --store.");
  // One copy per store and agent on this machine, so agents never wait on each other's git
  // locks. Named by a hash, so any URL and any name make a safe folder name.
  const agent = request.options["as"] ?? context.env["AMT_AS"] ?? "";
  const folder = createHash("sha256").update(`${store}\n${agent}`).digest("hex").slice(0, 16);
  return createGitStore({ git: makeGit(join(context.copies, folder), "git"), store });
}

function whoAmI(request: Request, context: AmtContext): string {
  return need(request.options["as"] ?? context.env["AMT_AS"], "Say who you are: set AMT_AS or pass --as.");
}

const agents: Command = async (request, context) => {
  const store = openStore(request, context);
  if (request.words[1] === "add") {
    const name = need(request.words[2], "Say who to add: amt agents add <name> <role>.");
    need(request.words[3], `Say what ${name} does: amt agents add <name> <role>.`);
    await addAgent(store, { name, role: request.words.slice(3).join(" ") });
    context.write(`Added ${name}.\n`);
    return;
  }
  const book = await store.addressBook();
  for (const agent of book.agents) {
    context.write(`${agent.name}: ${agent.role}\n`);
  }
  for (const skipped of book.passedOver) {
    context.write(`Passed over ${skipped.where}: ${skipped.reason}\n`);
  }
};

const send: Command = async (request, context) => {
  const store = openStore(request, context);
  const draft = {
    from: whoAmI(request, context),
    to: need(request.options["to"], "Say who it's to: pass --to.")
      .split(",")
      .map((name) => name.trim()),
    subject: need(request.options["subject"], "Give it a subject: pass --subject."),
    body: await context.readInput(),
  };
  const message = await sendMessage({ store, clock: context.clock }, draft);
  context.write(`${message.id}\n`);
};

const inbox: Command = async (request, context) => {
  const { messages, passedOver } = await unreadMessages(openStore(request, context), whoAmI(request, context));
  const lines = messages.map((message) => `${message.id}  from ${message.from}  ${message.subject}`);
  if (lines.length === 0) {
    lines.push("No unread messages.");
  }
  for (const skipped of passedOver) {
    lines.push(`Passed over ${skipped.where}: ${skipped.reason}`);
  }
  context.write(`${lines.join("\n")}\n`);
};

const read: Command = async (request, context) => {
  const id = need(request.words[1], "Say which message: amt read <id>.");
  const message = await readMessage(openStore(request, context), whoAmI(request, context), id);
  context.write(formatMessage(message));
};

/** The commands, by their first word. */
export const commands: Readonly<Record<string, Command>> = { agents, send, inbox, read };
