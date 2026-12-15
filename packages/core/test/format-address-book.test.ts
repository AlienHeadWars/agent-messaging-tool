import { describe, expect, it } from "vitest";
import { formatAddressBook } from "../src/format-address-book.js";

describe("an address book written as text", () => {
  it("lists each agent with what they do, a line each, and names each entry it passed over", () => {
    const book = {
      agents: [
        { name: "ada", role: "Writes the build scripts" },
        { name: "bob", role: "Reviews the docs" },
      ],
      passedOver: [{ where: "meta/agents.json entry 3", reason: "it has no role" }],
    };

    expect(formatAddressBook(book)).toBe("ada: Writes the build scripts\nbob: Reviews the docs\nPassed over meta/agents.json entry 3: it has no role\n");
  });
});
