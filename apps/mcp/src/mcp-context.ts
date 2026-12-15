import type { Clock } from "@agent-messaging-tool/core";

/** What the MCP server takes from the outside world. */
export interface McpContext {
  /** The environment, which names the store. */
  readonly env: Readonly<Record<string, string | undefined>>;
  /** The clock that stamps a sent message. */
  readonly clock: Clock;
  /** The folder that holds each agent's own copy of the store. */
  readonly copies: string;
  /** The path of amt's own script, which `join` tells the agent to run with node. */
  readonly amt: string;
}
