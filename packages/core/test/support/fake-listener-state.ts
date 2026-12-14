import type { Clock } from "../../src/clock.js";
import type { ListenerState } from "../../src/listener-state.js";

/** Makes a listener's state held in memory, which refuses a claim while another's is unexpired, as the file one does. */
export function makeFakeListenerState(clock: Clock): ListenerState {
  let expires: Date | undefined;
  let rung: string[] = [];
  return {
    claim: (until: Date): Promise<boolean> => {
      if (expires !== undefined && expires > clock.now()) {
        return Promise.resolve(false);
      }
      expires = until;
      return Promise.resolve(true);
    },
    renew: (until: Date): Promise<void> => {
      expires = until;
      return Promise.resolve();
    },
    release: (): Promise<void> => {
      expires = undefined;
      return Promise.resolve();
    },
    rung: (): Promise<string[]> => Promise.resolve([...rung]),
    setRung: (ids: readonly string[]): Promise<void> => {
      rung = [...ids];
      return Promise.resolve();
    },
  };
}
