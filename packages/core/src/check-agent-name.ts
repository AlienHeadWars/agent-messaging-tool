// Names become parts of branch names and of the header's receiver list, so they keep to
// characters that are safe in both.
const AGENT_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Says whether a name is lowercase letters and digits, with single hyphens between them.
 * @param name The name.
 * @returns True when it is an agent name.
 */
export function isAgentName(name: string): boolean {
  return AGENT_NAME.test(name);
}

/**
 * Throws unless a name is lowercase letters and digits, with single hyphens between them.
 * @param name The name to check.
 * @returns Nothing: it throws when the name isn't an agent name.
 */
export function checkAgentName(name: string): void {
  if (!isAgentName(name)) {
    // Quoted as JSON, so a line break or control code in a hand-edited name can't break the line it's reported on.
    throw new Error(`${JSON.stringify(name)} is not an agent name: use lowercase letters, digits and single hyphens.`);
  }
}
