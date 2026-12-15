import { createHash } from "node:crypto";
import { join } from "node:path";

/**
 * Names the folder that holds one agent's own copy of a store on this machine. Each store
 * and agent gets its own, so agents never wait on each other's git locks. It's named by a
 * hash, so any URL and any name make a safe folder name.
 * @param copies The folder that holds this machine's copies.
 * @param store The store's git URL or path.
 * @param agent The agent's name.
 * @returns The copy's folder.
 */
export function agentCopy(copies: string, store: string, agent: string): string {
  return join(copies, createHash("sha256").update(`${store}\n${agent}`).digest("hex").slice(0, 16));
}
