import { createHash } from "node:crypto";
import { join } from "node:path";
import { addAgent, formatMessage, readMessage, sendMessage, unreadMessages, waitForMail, wakeOnMail, type Inbox, type MessageStore } from "@agent-messaging-tool/core";
import { createGitStore, makeGit } from "@agent-messaging-tool/git-store";
import type { AmtContext } from "./amt-context.js";
import { makeFileListenerState } from "./file-listener-state.js";

/** A command line, read: the words, the options given, and whether to listen as a hook. */
export interface Request {
  readonly words: readonly string[];
  readonly options: Readonly<Record<string, string | undefined>>;
  readonly wake: boolean;
}

/** One of `amt`'s commands. It gives an exit code only when it isn't 0. */
export type Command = (request: Request, context: AmtContext) => Promise<number | undefined>;

/** The exit code of a listener whose time ran out with no mail: start it again. */
const NO_MAIL = 3;

/** The exit code that makes Claude Code wake an agent with what a hook wrote to standard error. */
export const WAKE = 2;

function need(value: string | undefined, missing: string): string {
  if (value === undefined) {
    throw new Error(missing);
  }
  return value;
}

function openStore(request: Request, context: AmtContext): MessageStore {
  return createGitStore({ git: makeGit(copyOf(request, context), "git"), store: storeOf(request, context) });
}

function storeOf(request: Request, context: AmtContext): string {
  return need(request.options["store"] ?? context.env["AMT_STORE"], "Say which store: set AMT_STORE or pass --store.");
}

// One copy per store and agent on this machine, so agents never wait on each other's git
// locks. Named by a hash, so any URL and any name make a safe folder name.
function copyOf(request: Request, context: AmtContext): string {
  const agent = request.options["as"] ?? context.env["AMT_AS"] ?? "";
  return join(context.copies, createHash("sha256").update(`${storeOf(request, context)}\n${agent}`).digest("hex").slice(0, 16));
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
  context.write(inboxLines(await unreadMessages(openStore(request, context), whoAmI(request, context))));
  return undefined;
};

const listen: Command = async (request, context) => {
  if (request.wake) {
    return wake(request, context);
  }
  const minutes = request.options["for"];
  const until = minutes === undefined ? undefined : new Date(context.clock.now().getTime() + readMinutes(minutes) * 60_000);
  const mail = await waitForMail({ store: openStore(request, context), clock: context.clock, wait: context.wait }, whoAmI(request, context), until);
  if (mail === undefined) {
    context.write("No mail yet.\n");
    return NO_MAIL;
  }
  context.write(inboxLines(mail));
  return undefined;
};

// Written for a Claude Code hook: it wakes the agent only for mail it hasn't woken it for,
// and says nothing when another listener for the agent is already listening.
async function wake(request: Request, context: AmtContext): Promise<number> {
  const minutes = need(request.options["for"], "Say how long to listen with --wake: --for <minutes>.");
  const until = new Date(context.clock.now().getTime() + readMinutes(minutes) * 60_000);
  const reader = whoAmI(request, context);
  const state = makeFileListenerState(copyOf(request, context), context.clock);
  const woke = await wakeOnMail({ store: openStore(request, context), clock: context.clock, wait: context.wait }, state, reader, until);
  if (woke.kind === "busy") {
    return 0;
  }
  context.writeError(
    woke.kind === "mail"
      ? `amt: new mail for ${reader} from ${woke.senders.join(", ")}. Run "amt inbox --as ${reader}" to list it.\n`
      : `amt: still listening for ${reader}; no new mail.\n`,
  );
  return WAKE;
}

function readMinutes(minutes: string): number {
  if (!/^[1-9]\d*$/.test(minutes)) {
    throw new Error("Say how long to listen in whole minutes: --for <minutes>.");
  }
  return Number(minutes);
}

function inboxLines({ messages, passedOver }: Inbox): string {
  const lines = messages.map((message) => `${message.id}  from ${message.from}  ${message.subject}`);
  if (lines.length === 0) {
    lines.push("No unread messages.");
  }
  for (const skipped of passedOver) {
    lines.push(`Passed over ${skipped.where}: ${skipped.reason}`);
  }
  return `${lines.join("\n")}\n`;
}

const read: Command = async (request, context) => {
  const id = need(request.words[1], "Say which message: amt read <id>.");
  const message = await readMessage(openStore(request, context), whoAmI(request, context), id);
  context.write(formatMessage(message));
};

/** The commands, by their first word. */
export const commands: Readonly<Record<string, Command>> = { agents, send, inbox, listen, read };
