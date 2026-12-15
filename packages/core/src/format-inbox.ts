import type { Inbox } from "./inbox.js";

/**
 * Writes an inbox as text for an agent to read: a line for each unread message, then a line
 * for each file the store passed over, so a broken file is seen rather than silently missed.
 * @param inbox The unread messages and the files passed over.
 * @returns The lines, each ending in a newline.
 */
export function formatInbox({ messages, passedOver }: Inbox): string {
  const lines = messages.map((message) => `${message.id}  from ${message.from}  ${message.subject}`);
  if (lines.length === 0) {
    lines.push("No unread messages.");
  }
  for (const skipped of passedOver) {
    lines.push(`Passed over ${skipped.where}: ${skipped.reason}`);
  }
  return `${lines.join("\n")}\n`;
}
