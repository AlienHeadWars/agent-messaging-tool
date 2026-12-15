import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import { makeFakeClock } from "../../../packages/core/test/support/fake-clock.js";
import { makeStore } from "../../../packages/git-store/test/support/stores.js";
import { makeTempFolder } from "../../../packages/git-store/test/support/temp-folder.js";
import { makeAmtServer } from "../src/make-amt-server.js";

const team = [
  { name: "ada", role: "Writes the build scripts" },
  { name: "bob", role: "Reviews the docs" },
];

interface Answer {
  readonly text: string;
  readonly isError: boolean;
}

/** Connects a real MCP client to the server, as Claude Code does, over a pair of linked in-memory transports. */
async function connect(env: Readonly<Record<string, string | undefined>>): Promise<(tool: string, args?: Record<string, unknown>) => Promise<Answer>> {
  const server = makeAmtServer({ env, clock: makeFakeClock(new Date("2026-12-15T09:30:00Z")), copies: await makeTempFolder() });
  const client = new Client({ name: "test-client", version: "0.0.0" });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  await client.connect(clientSide);
  return async (tool, args = {}): Promise<Answer> => {
    const result = await client.callTool({ name: tool, arguments: args });
    const content = result.content as readonly { readonly type: string; readonly text?: string }[];
    return { text: content.map((part) => part.text ?? "").join(""), isError: result.isError === true };
  };
}

describe("the amt MCP server", () => {
  it("offers an agent the tools to join, send, list its inbox, read and see who's in the address book", async () => {
    const server = makeAmtServer({ env: {}, clock: makeFakeClock(new Date("2026-12-15T09:30:00Z")), copies: await makeTempFolder() });
    const client = new Client({ name: "test-client", version: "0.0.0" });
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    await server.connect(serverSide);
    await client.connect(clientSide);

    const { tools } = await client.listTools();

    expect(tools.map((tool) => tool.name).sort()).toEqual(["agents", "inbox", "join", "read", "send"]);
    expect(client.getInstructions()).toContain("call join first");
  });

  it("lists the agents in the address book with what each does, before the session joins", async () => {
    const call = await connect({ AMT_STORE: await makeStore(team) });

    expect(await call("agents")).toEqual({ text: "ada: Writes the build scripts\nbob: Reviews the docs\n", isError: false });
  });

  it("joins the session as an agent in the address book and says how to hear of new mail", async () => {
    const store = await makeStore(team);
    const call = await connect({ AMT_STORE: store });

    const joined = await call("join", { name: "ada" });

    expect(joined.isError).toBe(false);
    expect(joined.text).toContain(`amt listen --wake --for 55 --as ada --store "${store}"`);
  });

  it("refuses to join as a name that isn't in the address book", async () => {
    const call = await connect({ AMT_STORE: await makeStore(team) });

    expect(await call("join", { name: "dan" })).toEqual({ text: "dan isn't in the address book, so has no inbox.", isError: true });
  });

  it("asks the agent to join before it sends, lists its inbox or reads", async () => {
    const call = await connect({ AMT_STORE: await makeStore(team) });
    const joinFirst = { text: "Call join first, with your name in the address book.", isError: true };

    expect(await call("send", { to: ["bob"], subject: "Hi", body: "Hello." })).toEqual(joinFirst);
    expect(await call("inbox")).toEqual(joinFirst);
    expect(await call("read", { id: "20261215T093000Z-ada-hi" })).toEqual(joinFirst);
  });

  it("sends a message from the agent the session joined as, which the receiver finds in their inbox and reads once", async () => {
    const store = await makeStore(team);
    const ada = await connect({ AMT_STORE: store });
    const bob = await connect({ AMT_STORE: store });
    await ada("join", { name: "ada" });
    await bob("join", { name: "bob" });

    const sent = await ada("send", { to: ["bob"], subject: "Hi", body: "The build is green." });

    expect(sent).toEqual({ text: "Sent 20261215T093000Z-ada-hi.", isError: false });
    expect(await bob("inbox")).toEqual({ text: "20261215T093000Z-ada-hi  from ada  Hi\n", isError: false });
    const read = await bob("read", { id: "20261215T093000Z-ada-hi" });
    expect(read.isError).toBe(false);
    expect(read.text).toContain("The build is green.");
    expect(await bob("inbox")).toEqual({ text: "No unread messages.\n", isError: false });
  });

  it("says which store is missing when none is set", async () => {
    const call = await connect({});

    expect(await call("agents")).toEqual({ text: "Say which store: set AMT_STORE.", isError: true });
  });
});
