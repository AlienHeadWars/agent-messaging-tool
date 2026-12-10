import { describe, expect, it } from "vitest";
import { formatMessage } from "../src/format-message.js";
import type { Message } from "../src/message.js";
import { parseMessage } from "../src/parse-message.js";

const message: Message = {
  id: "20261208T181500Z-ada-level-swap",
  from: "ada",
  to: ["bob", "cleo"],
  subject: "Level swap: step 1 reviewed",
  body: "The message, in **Markdown**.\n\n---\n\nA rule in the body is not a header.\n",
};

const written = [
  "---",
  "id: 20261208T181500Z-ada-level-swap",
  "from: ada",
  "to: [bob, cleo]",
  "subject: Level swap: step 1 reviewed",
  "---",
  "The message, in **Markdown**.",
  "",
  "---",
  "",
  "A rule in the body is not a header.",
  "",
].join("\n");

describe("formatMessage", () => {
  it("writes a short header a person can read without the tool, then the body", () => {
    expect(formatMessage(message)).toBe(written);
  });

  it("refuses a subject that runs over more than one line, since it would break the header", () => {
    expect(() => formatMessage({ ...message, subject: "one\ntwo" })).toThrow("subject must be one line");
  });

  it("refuses a name that isn't lowercase letters, digits and hyphens", () => {
    expect(() => formatMessage({ ...message, to: ["bob", "Cleo Smith"] })).toThrow('"Cleo Smith" is not an agent name');
    expect(() => formatMessage({ ...message, from: "ada/x" })).toThrow('"ada/x" is not an agent name');
  });

  it("refuses a message that names a receiver twice", () => {
    expect(() => formatMessage({ ...message, to: ["bob", "cleo", "bob"] })).toThrow("A message names bob more than once.");
  });

  it("refuses a message to nobody", () => {
    expect(() => formatMessage({ ...message, to: [] })).toThrow("A message needs at least one receiver");
  });
});

describe("parseMessage", () => {
  it("reads back exactly what formatMessage wrote", () => {
    expect(parseMessage(formatMessage(message))).toEqual(message);
  });

  it("reads a message to one receiver with an empty body", () => {
    const single: Message = { ...message, to: ["bob"], body: "" };
    expect(parseMessage(formatMessage(single))).toEqual(single);
  });

  it("refuses text with no header", () => {
    expect(() => parseMessage("Just some text.\n")).toThrow("not a message: no header");
  });

  it("refuses a header line with no field name", () => {
    const text = written.replace("from: ada", "from ada");
    expect(() => parseMessage(text)).toThrow('not a message: header line "from ada" has no field name');
  });

  it("refuses a header that is missing a field", () => {
    const text = written.replace("subject: Level swap: step 1 reviewed\n", "");
    expect(() => parseMessage(text)).toThrow("not a message: no subject");
  });

  it("refuses a receiver list that isn't in square brackets", () => {
    const text = written.replace("to: [bob, cleo]", "to: bob, cleo");
    expect(() => parseMessage(text)).toThrow("not a message: to must be a list such as [bob, cleo]");
  });

  it("refuses a name in the header that isn't an agent name", () => {
    const text = written.replace("from: ada", "from: Ada Lovelace");
    expect(() => parseMessage(text)).toThrow('"Ada Lovelace" is not an agent name');
  });
});
