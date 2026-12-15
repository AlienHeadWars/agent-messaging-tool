import { describe, expect, it } from "vitest";
import * as library from "../src/index.js";

describe("core's entry point", () => {
  it("offers sending, reading, checking a reader, read state, the address book, inbox and message as text, adding agents, listening and waking, and the format and address book a store needs", () => {
    expect(Object.keys(library).sort()).toEqual([
      "addAgent",
      "addToAddressBook",
      "checkReader",
      "formatAddressBook",
      "formatInbox",
      "formatMessage",
      "messageDay",
      "parseAddressBook",
      "parseMessage",
      "printable",
      "readMessage",
      "readMessages",
      "sendMessage",
      "unreadMessages",
      "waitForMail",
      "wakeOnMail",
    ]);
  });
});
