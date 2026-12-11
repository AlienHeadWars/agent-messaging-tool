import type { Clock, Wait } from "@agent-messaging-tool/core";

/** Everything `amt` reaches outside itself, passed in so the tests can stand in for the terminal. */
export interface AmtContext {
  /** The environment, for `AMT_STORE` and `AMT_AS`. */
  readonly env: Readonly<Record<string, string | undefined>>;
  /** Reads standard input to its end: a message's body. */
  readInput(): Promise<string>;
  /** Writes to standard output. */
  write(text: string): void;
  /** Writes to standard error. */
  writeError(text: string): void;
  readonly clock: Clock;
  /** Waits between a listener's checks. */
  readonly wait: Wait;
  /** The folder that holds this machine's copy of each store. */
  readonly copies: string;
}
