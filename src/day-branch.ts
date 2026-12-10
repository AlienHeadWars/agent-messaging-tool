/** The parts of a day branch's name. */
export interface DayBranch {
  /** The UTC day, as `yyyy-mm-dd`. */
  readonly day: string;
  readonly receiver: string;
  readonly sender: string;
}

const DAY_BRANCH = /^day\/(\d{4}-\d{2}-\d{2})\/([^/]+)\/([^/]+)$/;

/**
 * Names the branch that holds one sender's messages to one receiver on one UTC day.
 * @param sentAt When the message is sent.
 * @param receiver The receiver's name.
 * @param sender The sender's name.
 * @returns A branch name such as `day/2026-12-10/bob/ada`.
 */
export function dayBranch(sentAt: Date, receiver: string, sender: string): string {
  return `day/${sentAt.toISOString().slice(0, 10)}/${receiver}/${sender}`;
}

/**
 * Reads a day branch's name.
 * @param branch A branch name, without `refs/heads/`.
 * @returns Its parts, or undefined when it isn't a day branch.
 */
export function parseDayBranch(branch: string): DayBranch | undefined {
  const parts = DAY_BRANCH.exec(branch);
  if (parts === null) {
    return undefined;
  }
  const [, day = "", receiver = "", sender = ""] = parts;
  return { day, receiver, sender };
}
