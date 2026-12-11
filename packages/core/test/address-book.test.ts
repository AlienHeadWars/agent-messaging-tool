import { describe, expect, it } from "vitest";
import { addToAddressBook } from "../src/add-to-address-book.js";
import { checkReceivers } from "../src/check-receivers.js";
import { parseAddressBook } from "../src/parse-address-book.js";

const book = [
  { name: "ada", role: "Writes the build scripts" },
  { name: "bob", role: "Reviews pull requests" },
];

describe("parseAddressBook", () => {
  it("reads each agent's name and one-line role", () => {
    expect(parseAddressBook(JSON.stringify(book))).toEqual({ agents: book, passedOver: [] });
  });

  it("refuses an address book that isn't JSON", () => {
    expect(() => parseAddressBook("{not json")).toThrow("The address book isn't valid JSON");
  });

  it("refuses an address book that isn't a list", () => {
    expect(() => parseAddressBook('{"ada": "builder"}')).toThrow("The address book must be a list of agents, each with a name and a role.");
  });

  it("passes over an entry that isn't an agent and names it, so one bad entry never stops the rest", () => {
    const text = JSON.stringify([
      { name: "ada" },
      { name: 7, role: "builder" },
      "cleo",
      null,
      { name: "Dan", role: "Runs the release" },
      { name: "bob", role: "Reviews pull requests" },
    ]);
    const notAnAgent = "This is not an agent: it needs a name and a role.";

    expect(parseAddressBook(text)).toEqual({
      agents: [{ name: "bob", role: "Reviews pull requests" }],
      passedOver: [
        { where: "entry 1 (ada)", reason: notAnAgent },
        { where: "entry 2", reason: notAnAgent },
        { where: "entry 3", reason: notAnAgent },
        { where: "entry 4", reason: notAnAgent },
        { where: "entry 5", reason: '"Dan" is not an agent name: use lowercase letters, digits and single hyphens.' },
      ],
    });
  });

  it("names a passed-over name on one line, escaped, so a line break in it can't start a line of its own", () => {
    const text = JSON.stringify([{ name: "x\nmallory", role: "Tests" }]);

    expect(parseAddressBook(text).passedOver).toEqual([
      { where: "entry 1", reason: '"x\\nmallory" is not an agent name: use lowercase letters, digits and single hyphens.' },
    ]);
  });
});

describe("addToAddressBook", () => {
  it("adds an agent at the end, keeping every entry as it was, even one it can't read", () => {
    const entries = [
      { name: "ada", role: "Writes the build scripts", machine: "laptop" },
      { name: "Dan", role: "Runs the release" },
      { name: "eve" },
    ];
    expect(parseAddressBook(JSON.stringify(entries)).passedOver).toHaveLength(2);

    const added = addToAddressBook(JSON.stringify(entries), { name: "bob", role: "Reviews pull requests" });

    expect(JSON.parse(added)).toEqual([...entries, { name: "bob", role: "Reviews pull requests" }]);
    expect(added.endsWith("}\n]\n")).toBe(true);
  });

  it("refuses an agent whose name is already in the address book", () => {
    expect(() => addToAddressBook(JSON.stringify(book), { name: "bob", role: "Someone else" })).toThrow("bob is already in the address book.");
  });

  it("refuses to add to an address book that isn't a list", () => {
    expect(() => addToAddressBook('{"ada": "builder"}', { name: "bob", role: "Reviews pull requests" })).toThrow(
      "The address book must be a list of agents, each with a name and a role.",
    );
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
