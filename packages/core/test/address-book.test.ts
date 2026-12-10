import { describe, expect, it } from "vitest";
import { checkReceivers } from "../src/check-receivers.js";
import { parseAddressBook } from "../src/parse-address-book.js";

const book = [
  { name: "ada", role: "Writes the build scripts" },
  { name: "bob", role: "Reviews pull requests" },
];

describe("parseAddressBook", () => {
  it("reads each agent's name and one-line role", () => {
    expect(parseAddressBook(JSON.stringify(book))).toEqual(book);
  });

  it("refuses an address book that isn't JSON", () => {
    expect(() => parseAddressBook("{not json")).toThrow("The address book isn't valid JSON");
  });

  it("refuses an address book that isn't a list", () => {
    expect(() => parseAddressBook('{"ada": "builder"}')).toThrow("The address book must be a list of agents, each with a name and a role.");
  });

  it("passes over an entry that isn't an agent, so one bad entry never stops the rest", () => {
    const text = JSON.stringify([
      { name: "ada" },
      { name: 7, role: "builder" },
      "cleo",
      null,
      { name: "Dan", role: "Runs the release" },
      { name: "bob", role: "Reviews pull requests" },
    ]);

    expect(parseAddressBook(text)).toEqual([{ name: "bob", role: "Reviews pull requests" }]);
  });
});

describe("checkReceivers", () => {
  it("accepts receivers who are all in the address book", () => {
    expect(() => {
      checkReceivers(book, ["ada", "bob"]);
    }).not.toThrow();
  });

  it("refuses a send to a name that isn't in the address book, naming it", () => {
    expect(() => {
      checkReceivers(book, ["bob", "cleo", "dan"]);
    }).toThrow("Not in the address book: cleo, dan. Nothing was sent.");
  });
});
