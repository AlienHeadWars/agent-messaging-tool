import type { Clock } from "./clock.js";
import type { Inbox } from "./inbox.js";
import type { ListenerState } from "./listener-state.js";
import { CHECK_EVERY_MS, waitForMail, type ListenContext } from "./wait-for-mail.js";

/** What a waking listener found: new mail and who sent it, or none before its time was up. */
export type Wake = { readonly kind: "mail"; readonly senders: readonly string[] } | { readonly kind: "quiet" };

// A listener renews its claim before every wait, for that wait and a minute for the check
// after it. One that dies stops renewing, so its claim lapses within 90 seconds, whatever
// became of its process, and a waiting listener takes over.
const LEASE_MS = CHECK_EVERY_MS + 60_000;

/**
 * Waits for mail the agent hasn't been woken for, so a hook can wake an idle agent once
 * for each lot of new mail, however long it leaves the mail unread. While another listener
 * for the agent holds the claim, it waits, and takes over if that one stops.
 * @param context The store, the clock and the wait.
 * @param state The claim and the record of mail already woken for, on this machine.
 * @param reader The agent's name.
 * @param until When to stop waiting.
 * @returns Who sent the new mail, or that there was none before its time was up.
 */
export async function wakeOnMail(context: ListenContext, state: ListenerState, reader: string, until: Date): Promise<Wake> {
  for (;;) {
    if (!(await claimWhenFree(context, state, until))) {
      return { kind: "quiet" };
    }
    const wake = await listenWhileHeld(context, state, reader, until);
    if (wake !== undefined) {
      return wake;
    }
  }
}

// Undefined when another listener took the claim over, as one does from a listener that
// stalled past its lease, as when its machine slept: that one wakes the agent instead.
async function listenWhileHeld(context: ListenContext, state: ListenerState, reader: string, until: Date): Promise<Wake | undefined> {
  try {
    const renewing: ListenContext = {
      ...context,
      // A renewal that finds the claim lost is left alone here: the listener finds out before it wakes anyone.
      wait: async (milliseconds: number): Promise<void> => {
        await state.renew(lease(context.clock));
        await context.wait(milliseconds);
      },
    };
    const rung = new Set(await state.rung());
    const inbox = await waitForMail(renewing, reader, until, rung);
    if (inbox === undefined) {
      return { kind: "quiet" };
    }
    if (!(await state.renew(lease(context.clock)))) {
      return undefined;
    }
    await state.setRung(inbox.messages.map((message) => message.id));
    return { kind: "mail", senders: newSenders(inbox, rung) };
  } finally {
    await state.release();
  }
}

// Asks only the claim, never the store, so a waiting listener costs nothing but a file read.
async function claimWhenFree(context: ListenContext, state: ListenerState, until: Date): Promise<boolean> {
  for (;;) {
    if (await state.claim(lease(context.clock))) {
      return true;
    }
    const left = until.getTime() - context.clock.now().getTime();
    if (left <= 0) {
      return false;
    }
    await context.wait(Math.min(CHECK_EVERY_MS, left));
  }
}

function lease(clock: Clock): Date {
  return new Date(clock.now().getTime() + LEASE_MS);
}

function newSenders(inbox: Inbox, rung: ReadonlySet<string>): string[] {
  return [...new Set(inbox.messages.filter((message) => !rung.has(message.id)).map((message) => message.from))];
}
