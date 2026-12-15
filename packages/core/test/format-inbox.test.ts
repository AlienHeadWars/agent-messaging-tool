import { describe, expect, it } from "vitest";
import { formatInbox } from "../src/format-inbox.js";

describe("an inbox written as text", () => {
  it("lists each unread message's id, sender and subject, a line each", () => {
    const inbox = {
      messages: [
        { id: "20261210T093000Z-ada-hi", from: "ada", to: ["bob"], subject: "Hi", body: "" },
        { id: "20261210T093100Z-cleo-docs", from: "cleo", to: ["bob"], subject: "Docs", body: "" },
      ],
      passedOver: [],
    };

    expect(formatInbox(inbox)).toBe("20261210T093000Z-ada-hi  from ada  Hi\n20261210T093100Z-cleo-docs  from cleo  Docs\n");
  });

  it("says so when there's nothing unread, and names each file it passed over", () => {
    const inbox = { messages: [], passedOver: [{ where: "day/2026-12-10/bob/ada:x.md", reason: "it has no header" }] };

    expect(formatInbox(inbox)).toBe("No unread messages.\nPassed over day/2026-12-10/bob/ada:x.md: it has no header\n");
  });
});
