/**
 * Quotes a word for the agent's shell, so the shell reads it whole and as written.
 * @param word The word, such as a path or a store's URL.
 * @returns The word in single quotes, each single quote in it closed, escaped and reopened.
 */
export function shellQuote(word: string): string {
  return `'${word.replaceAll("'", "'\\''")}'`;
}
