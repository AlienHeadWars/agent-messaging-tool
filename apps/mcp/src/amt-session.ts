import type { MessageStore } from "@agent-messaging-tool/core";
import { agentCopy, createGitStore, makeGit } from "@agent-messaging-tool/git-store";
import type { McpContext } from "./mcp-context.js";

// The copy a session reads the address book through before it has joined. It isn't an agent
// name, so it's never an agent's own copy.
const BEFORE_JOINING = "(before joining)";

/** One MCP session's hold on the store: which store it is, and the agent the session joined as. */
export interface AmtSession {
  /** The store's name or path, from the environment. */
  readonly storeName: () => string;
  /** Opens the store through an agent's own copy: the joined agent's, unless another is named. */
  readonly openStore: (agent?: string) => MessageStore;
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
    if (store === undefined || store === "") {
      throw new Error("Say which store: set AMT_STORE in the env of your Claude Code settings, such as ~/.claude/settings.json, then start a new session.");
    }
    return store;
  };
  return {
    storeName,
    openStore: (agent = joined ?? BEFORE_JOINING) => createGitStore({ git: makeGit(agentCopy(context.copies, storeName(), agent), "git"), store: storeName() }),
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
