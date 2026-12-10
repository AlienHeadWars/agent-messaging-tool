/** Tells the time. Passed in, so the tests decide what time it is. */
export interface Clock {
  now(): Date;
}
