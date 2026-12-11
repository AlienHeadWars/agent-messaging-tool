/** Waits a while. Passed in, so the tests decide what happens meanwhile and never wait for real. */
export type Wait = (milliseconds: number) => Promise<void>;
