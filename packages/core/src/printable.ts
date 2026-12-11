// Control characters (Unicode's Cc: C0, DEL and C1) other than tab and newline, which a
// terminal reads as commands to move the cursor, clear the screen, retitle the window and so
// on; and the bidi controls, which make text read differently from what it is.
const CONTROL = /[^\P{Cc}\t\n]|[\u202a-\u202e\u2066-\u2069]/gu;

/**
 * Makes text safe to print to a terminal, since much of what `amt` prints was written by
 * another agent or by hand: each control character, bidi controls included, is shown as an
 * escape such as `\u001b`.
 * Tabs and lines are kept, and a Windows line ending becomes a plain one.
 * @param text The text.
 * @returns The text, safe to print.
 */
export function printable(text: string): string {
  return text.replaceAll("\r\n", "\n").replace(CONTROL, (control) => `\\u${control.charCodeAt(0).toString(16).padStart(4, "0")}`);
}
