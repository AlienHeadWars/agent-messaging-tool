import type { Message } from "./message.js";

/** A file the store couldn't read as a message, and why. */
export interface PassedOver {
  /** Where the store found it, in the store's own terms. */
  readonly where: string;
  /** Why it isn't a message. */
  readonly reason: string;
}

/** What a receiver's read gives back: the messages, and any file it had to pass over. */
export interface Inbox {
  readonly messages: readonly Message[];
  readonly passedOver: readonly PassedOver[];
}
