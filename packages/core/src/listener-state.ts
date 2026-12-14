/**
 * What a listener keeps between runs, on the machine it runs on: a claim, so only one
 * listener per agent wakes it, and a record of the mail it has woken it for.
 */
export interface ListenerState {
  /**
   * Claims the listener until `expires`, unless another holds an unexpired claim.
   * @returns Whether this listener now holds the claim.
   */
  claim(expires: Date): Promise<boolean>;
  /** Extends the claim this listener holds until `expires`. */
  renew(expires: Date): Promise<void>;
  /** Gives up the claim. */
  release(): Promise<void>;
  /** @returns The IDs of the unread mail it last woke the agent for. */
  rung(): Promise<string[]>;
  /** Records the IDs of the unread mail it has woken the agent for. */
  setRung(ids: readonly string[]): Promise<void>;
}
