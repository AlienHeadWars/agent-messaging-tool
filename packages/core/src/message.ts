/** A message: who sent it to whom, its subject and its Markdown body. */
export interface Message {
  /** Unique within the store, as made by `makeMessageId`. */
  readonly id: string;
  /** The sender's name. */
  readonly from: string;
  /** The receivers' names, at least one. */
  readonly to: readonly string[];
  /** One line. */
  readonly subject: string;
  /** Markdown. */
  readonly body: string;
}
