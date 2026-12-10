import { checkAgentName } from "./check-agent-name.js";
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

function checkMessage(message: Message): void {
  if (/[\r\n]/.test(message.subject)) {
    throw new Error("The subject must be one line.");
  }
  if (message.to.length === 0) {
    throw new Error("A message needs at least one receiver.");
  }
  for (const name of [message.from, ...message.to]) {
    checkAgentName(name);
  }
}
