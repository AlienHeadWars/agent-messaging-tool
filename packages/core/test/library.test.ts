import { describe, expect, it } from "vitest";
import * as library from "../src/index.js";

describe("core's entry point", () => {
  it("offers sending and reading, and the format and address book a store needs", () => {
    expect(Object.keys(library).sort()).toEqual([
      "formatMessage",
      "messageDay",
      "parseAddressBook",
      "parseMessage",
      "readMessages",
      "sendMessage",
    ]);
  });
});
