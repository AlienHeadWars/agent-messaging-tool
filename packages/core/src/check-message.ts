import { checkAgentName } from "./check-agent-name.js";
import type { Message } from "./message.js";

/**
 * Throws unless a message can be written and delivered: a one-line subject, at least one
 * receiver, agent names throughout, and no receiver named twice.
 * @param message The message to check.
 * @returns Nothing: it throws, saying what is wrong, when the message can't be sent.
 */
export function checkMessage(message: Message): void {
  if (/[\r\n]/.test(message.subject)) {
    throw new Error("The subject must be one line.");
  }
  if (message.to.length === 0) {
    throw new Error("A message needs at least one receiver.");
  }
  for (const name of [message.from, ...message.to]) {
    checkAgentName(name);
  }
  checkNoRepeats(message.to);
}

// A store delivers once per receiver, so a repeated name can't mean anything it can do.
// The sender meant something by it, though: refuse and say so, rather than quietly drop it.
function checkNoRepeats(receivers: readonly string[]): void {
  const repeated = receivers.find((name, index) => receivers.indexOf(name) !== index);
  if (repeated !== undefined) {
    throw new Error(`A message names ${repeated} more than once. Nothing was sent.`);
  }
}
