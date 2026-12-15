/**
 * Refuses a store's URL that carries a credential over HTTP or HTTPS, since the URL is kept in
 * plain settings and shown in the command `join` gives. An SSH URL's user name is no secret.
 * @param store The store's URL or path.
 * @returns Nothing: it throws when the URL holds a credential.
 */
export function checkStoreUrl(store: string): void {
  const url = URL.parse(store);
  if (url !== null && /^https?:$/.test(url.protocol) && `${url.username}${url.password}` !== "") {
    throw new Error("The store's URL holds a credential. Keep the store's credentials in git's credential helper, not in its URL.");
  }
}
