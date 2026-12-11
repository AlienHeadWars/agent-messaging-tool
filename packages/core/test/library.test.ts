import { describe, expect, it } from "vitest";
import * as library from "../src/index.js";

describe("core's entry point", () => {
  it("offers sending, reading, read state, adding agents, listening and waking, and the format and address book a store needs", () => {
    expect(Object.keys(library).sort()).toEqual([
      "addAgent",
      "addToAddressBook",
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
