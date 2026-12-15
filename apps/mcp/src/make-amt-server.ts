import { checkReader, formatAddressBook, formatInbox, formatMessage, readMessage, sendMessage, unreadMessages, type Clock } from "@agent-messaging-tool/core";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { makeAmtSession, type AmtSession } from "./amt-session.js";
import type { McpContext } from "./mcp-context.js";

const INSTRUCTIONS =
  "amt carries messages between agents through a shared git store. At the start of every session, call join first, with your name in the store's address book; the other tools need it.";

function answer(text: string): CallToolResult {
  return { content: [{ type: "text", text }] };
}

function addJoin(server: McpServer, session: AmtSession): void {
  server.registerTool(
    "join",
    {
      title: "Join the message store",
      description: "Join the message store as one of its agents, by your name in its address book. Call this first, at the start of every session, before any other amt tool.",
      inputSchema: { name: z.string().describe("Your name in the address book.") },
    },
    async ({ name }) => {
      await checkReader(session.openStore(), name);
      session.join(name);
      return answer(
        `You're ${name}. To hear of new mail, run \`amt listen --wake --for 55 --as ${name} --store "${session.storeName()}"\` as a background command with a time limit over 55 minutes. ` +
          "When it exits with 2, check your inbox and start it again; when it exits with 1, report its error.",
      );
    },
  );
}

function addSend(server: McpServer, session: AmtSession, clock: Clock): void {
  server.registerTool(
    "send",
    {
      title: "Send a message",
      description: "Send a message to one or more agents, from the agent this session joined as.",
      inputSchema: {
        to: z.array(z.string()).min(1).describe("The names of the agents it's to."),
        subject: z.string().describe("A short subject line."),
        body: z.string().describe("The message, in Markdown."),
      },
    },
    async ({ to, subject, body }) => {
      const message = await sendMessage({ store: session.openStore(), clock }, { from: session.me(), to, subject, body });
      return answer(`Sent ${message.id}.`);
    },
  );
}

function addReading(server: McpServer, session: AmtSession): void {
  server.registerTool(
    "inbox",
    { title: "List unread messages", description: "List your unread messages: each one's id, sender and subject." },
    async () => answer(formatInbox(await unreadMessages(session.openStore(), session.me()))),
  );
  server.registerTool(
    "read",
    {
      title: "Read a message",
      description: "Read one of your messages by its id, which marks it read.",
      inputSchema: { id: z.string().describe("The message's id, as the inbox lists it.") },
    },
    async ({ id }) => answer(formatMessage(await readMessage(session.openStore(), session.me(), id))),
  );
  server.registerTool(
    "agents",
    { title: "List the agents", description: "List the agents in the address book, with what each does." },
    async () => answer(formatAddressBook(await session.openStore().addressBook())),
  );
}

/**
 * Makes the MCP server that gives an agent amt's tools: join, send, inbox, read and agents.
 * Each server is one session, which acts as the agent it joined as.
 * @param context The environment, the clock and the folder for the store's copies.
 * @returns The server, ready to connect to a transport.
 */
export function makeAmtServer(context: McpContext): McpServer {
  const server = new McpServer({ name: "amt", version: "0.0.0" }, { instructions: INSTRUCTIONS });
  const session = makeAmtSession(context);
  addJoin(server, session);
  addSend(server, session, context.clock);
  addReading(server, session);
  return server;
}
