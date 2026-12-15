import type { MessageStore } from "@agent-messaging-tool/core";
import { agentCopy, createGitStore, makeGit } from "@agent-messaging-tool/git-store";
import type { McpContext } from "./mcp-context.js";

/** One MCP session's hold on the store: which store it is, and the agent the session joined as. */
export interface AmtSession {
  /** The store's name or path, from the environment. */
  readonly storeName: () => string;
  /** Opens the store through the joined agent's own copy. */
  readonly openStore: () => MessageStore;
  /** The agent the session joined as; it throws when the session hasn't joined. */
  readonly me: () => string;
  /** Remembers the agent the session joined as. */
  readonly join: (name: string) => void;
}

/**
 * Starts a session, not yet joined as anyone.
 * @param context The environment and the folder for the store's copies.
 * @returns The session.
 */
export function makeAmtSession(context: Pick<McpContext, "env" | "copies">): AmtSession {
  let joined: string | undefined;
  const storeName = (): string => {
    const store = context.env["AMT_STORE"];
    if (store === undefined) {
      throw new Error("Say which store: set AMT_STORE.");
    }
    return store;
  };
  return {
    storeName,
    openStore: () => createGitStore({ git: makeGit(agentCopy(context.copies, storeName(), joined ?? ""), "git"), store: storeName() }),
    me: (): string => {
      if (joined === undefined) {
        throw new Error("Call join first, with your name in the address book.");
      }
      return joined;
    },
    join: (name): void => {
      joined = name;
    },
  };
}
