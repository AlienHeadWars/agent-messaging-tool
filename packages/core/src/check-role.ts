/**
 * Throws unless a role is one line.
 * @param role What an agent does.
 * @returns Nothing: it throws when the role spans lines.
 */
export function checkRole(role: string): void {
  if (/[\r\n]/.test(role)) {
    throw new Error("A role is one line.");
  }
}
