import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { agentCopy } from "../src/agent-copy.js";

describe("each agent's own copy of a store", () => {
  it("is a folder of its own for each store and agent, so agents never wait on each other's git locks", () => {
    const copies = join("home", "ada", ".cache", "agent-messaging-tool");
    const ada = agentCopy(copies, "https://example.com/team/store.git", "ada");

    expect(dirname(ada)).toBe(copies);
    expect(ada.slice(copies.length + 1)).toMatch(/^[0-9a-f]{16}$/);
    expect(agentCopy(copies, "https://example.com/team/store.git", "ada")).toBe(ada);
    expect(agentCopy(copies, "https://example.com/team/store.git", "bob")).not.toBe(ada);
    expect(agentCopy(copies, "https://example.com/team/other.git", "ada")).not.toBe(ada);
  });
});
