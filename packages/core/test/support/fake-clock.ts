import type { Clock } from "../../src/clock.js";

/** A clock that stands still until the test moves it. */
export interface FakeClock extends Clock {
  set(time: Date): void;
}

/** Makes a clock that reads `start` until `set` moves it. */
export function makeFakeClock(start: Date): FakeClock {
  let time = start;
  return {
    now: (): Date => new Date(time),
    set: (next: Date): void => {
      time = next;
    },
  };
}
