import { checkMessage } from "./check-message.js";
import type { Message } from "./message.js";

/**
 * Writes a message as the text the store keeps: a short header, then the body.
 * @param message The message to write.
 * @returns The message's text, which `parseMessage` reads back exactly.
 */
export function formatMessage(message: Message): string {
  checkMessage(message);
  const header = [
    "---",
    `id: ${message.id}`,
    `from: ${message.from}`,
    `to: [${message.to.join(", ")}]`,
    `subject: ${message.subject}`,
    "---",
  ];
  return `${header.join("\n")}\n${message.body}`;
}
