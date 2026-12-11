import type { Inbox } from "./inbox.js";
import type { ListenerState } from "./listener-state.js";
import { waitForMail, type ListenContext } from "./wait-for-mail.js";

/** What a waking listener found: new mail and who sent it, no new mail, or another listener already listening. */
export type Wake = { readonly kind: "mail"; readonly senders: readonly string[] } | { readonly kind: "quiet" } | { readonly kind: "busy" };

// The claim outlives the listener's time by this much, so a listener that dies blocks the
// next only briefly, while one that's finishing its last check is never overtaken.
const CLAIM_GRACE_MS = 120_000;

/**
 * Waits for mail the agent hasn't been woken for, so a hook can wake an idle agent once
 * for each lot of new mail, however long it leaves the mail unread.
 * @param context The store, the clock and the wait.
 * @param state The claim and the record of mail already woken for, on this machine.
 * @param reader The agent's name.
 * @param until When to stop waiting.
 * @returns Who sent the new mail, or that there was none, or that another listener holds the claim.
 */
export async function wakeOnMail(context: ListenContext, state: ListenerState, reader: string, until: Date): Promise<Wake> {
  if (!(await state.claim(new Date(until.getTime() + CLAIM_GRACE_MS)))) {
    return { kind: "busy" };
  }
  try {
    const rung = new Set(await state.rung());
    const inbox = await waitForMail(context, reader, until, rung);
    if (inbox === undefined) {
      return { kind: "quiet" };
    }
    await state.setRung(inbox.messages.map((message) => message.id));
    return { kind: "mail", senders: newSenders(inbox, rung) };
  } finally {
    await state.release();
  }
}

function newSenders(inbox: Inbox, rung: ReadonlySet<string>): string[] {
  return [...new Set(inbox.messages.filter((message) => !rung.has(message.id)).map((message) => message.from))];
}
