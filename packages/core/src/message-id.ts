const SLUG_LENGTH = 40;

/**
 * Makes a message's ID: its UTC send time to the second, its sender and a slug of its subject,
 * so that a person reading the store can tell messages apart at a glance.
 * @param sentAt When the message is sent.
 * @param from The sender's name.
 * @param subject The message's subject.
 * @returns An ID such as `20261208T181500Z-ada-level-swap`.
 */
export function makeMessageId(sentAt: Date, from: string, subject: string): string {
  const time = sentAt.toISOString().replace(/\.\d{3}Z$/, "Z").replaceAll("-", "").replaceAll(":", "");
  return `${time}-${from}-${slugOf(subject)}`;
}

function slugOf(subject: string): string {
  const slug = subject
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .slice(0, SLUG_LENGTH)
    .replaceAll(/^-+|-+$/g, "");
  return slug === "" ? "message" : slug;
}

/**
 * Reads the UTC day a message was sent on from its ID, so every store files a message
 * under the same day its ID names.
 * @param id An ID made by `makeMessageId`.
 * @returns The day, as `yyyy-mm-dd`.
 */
export function messageDay(id: string): string {
  return `${id.slice(0, 4)}-${id.slice(4, 6)}-${id.slice(6, 8)}`;
}
