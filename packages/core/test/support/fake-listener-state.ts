import type { Clock } from "../../src/clock.js";
import type { ListenerState } from "../../src/listener-state.js";

/**
 * Makes the listener state of one agent on one machine, held in memory. Each call of the
 * function it returns is another listener sharing it, which, as with the files, can't
 * renew or let go of a claim another listener has taken over.
 */
export function makeFakeListenerStates(clock: Clock): () => ListenerState {
  const shared: { expires?: Date; rung: string[] } = { rung: [] };
  return (): ListenerState => {
    let mine: Date | undefined;
    const holds = (): boolean => shared.expires !== undefined && shared.expires === mine;
    return {
      claim: (until: Date): Promise<boolean> => {
        if (shared.expires !== undefined && shared.expires > clock.now()) {
          return Promise.resolve(false);
        }
        shared.expires = mine = until;
        return Promise.resolve(true);
      },
      renew: (until: Date): Promise<boolean> => {
        if (!holds()) {
          return Promise.resolve(false);
        }
        shared.expires = mine = until;
        return Promise.resolve(true);
      },
      release: (): Promise<void> => {
        if (holds()) {
          shared.expires = undefined;
        }
        return Promise.resolve();
      },
      rung: (): Promise<string[]> => Promise.resolve([...shared.rung]),
      setRung: (ids: readonly string[]): Promise<void> => {
        shared.rung = [...ids];
        return Promise.resolve();
      },
    };
  };
}
