import { checkAgentName } from "./check-agent-name.js";
import type { Message } from "./message.js";

const MESSAGE = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/;
const RECEIVERS = /^\[.*\]$/;
const FIELD_SEPARATOR = ": ";

/**
 * Reads a message's text, as `formatMessage` writes it.
 * @param text The message's text.
 * @returns The message.
 */
export function parseMessage(text: string): Message {
  const parts = MESSAGE.exec(text);
  if (parts === null) {
    throw new Error("This is not a message: no header.");
  }
  const [, header = "", body = ""] = parts;
  const fields = readFields(header);
  const message: Message = {
    id: field(fields, "id"),
    from: field(fields, "from"),
    to: readReceivers(field(fields, "to")),
    subject: field(fields, "subject"),
    body,
  };
  for (const name of [message.from, ...message.to]) {
    checkAgentName(name);
  }
  return message;
}

function readFields(header: string): Map<string, string> {
  const fields = new Map<string, string>();
  for (const line of header.split("\n")) {
    const separator = line.indexOf(FIELD_SEPARATOR);
    if (separator === -1) {
      throw new Error(`This is not a message: header line "${line}" has no field name.`);
    }
    fields.set(line.slice(0, separator), line.slice(separator + FIELD_SEPARATOR.length));
  }
  return fields;
}

function field(fields: Map<string, string>, name: string): string {
  const value = fields.get(name);
  if (value === undefined) {
    throw new Error(`This is not a message: no ${name}.`);
  }
  return value;
}

function readReceivers(value: string): string[] {
  if (!RECEIVERS.test(value)) {
    throw new Error("This is not a message: to must be a list such as [bob, cleo].");
  }
  return value.slice(1, -1).split(", ");
}
