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
