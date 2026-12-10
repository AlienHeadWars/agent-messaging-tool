/**
 * Names a store branch's ref in the copy.
 * @param branch The branch's name in the store.
 * @returns The ref it was fetched to.
 */
export function storeRef(branch: string): string {
  return `refs/store/${branch}`;
}
