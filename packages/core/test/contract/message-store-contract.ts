import { describe, expect, it } from "vitest";
import type { Agent } from "../../src/parse-address-book.js";
import type { Message } from "../../src/message.js";
import type { MessageStore } from "../../src/message-store.js";
import { addAgent } from "../../src/add-agent.js";
import { readMessage } from "../../src/read-message.js";
import { readMessages } from "../../src/read-messages.js";
import { unreadMessages } from "../../src/unread-messages.js";
import { sendMessage } from "../../src/send-message.js";
import { waitForMail } from "../../src/wait-for-mail.js";
import { wakeOnMail } from "../../src/wake-on-mail.js";
import type { ListenerState } from "../../src/listener-state.js";
import { makeFakeClock } from "../support/fake-clock.js";
import { makeFakeListenerStates } from "../support/fake-listener-state.js";

/** The office the tests use: made-up agents only. */
export const office: readonly Agent[] = [
  { name: "ada", role: "Writes the build scripts" },
  { name: "bob", role: "Reviews pull requests" },
  { name: "cleo", role: "Keeps the docs" },
  { name: "dan", role: "Runs the release" },
];

/** One empty store, shared by every session opened on it. */
export interface ContractStore {
  /** Opens a new session on the store, as another agent or machine would. */
  session(): Promise<MessageStore>;
}

/** Makes a new, empty store holding this address book, or none when it's undefined. */
export type MakeContractStore = (addressBook: readonly Agent[] | undefined) => Promise<ContractStore>;

const morning = new Date("2026-12-10T09:30:00Z");

/** A session whose first reads of mail fail, as they would while the store can't be reached. */
function failingFirst(session: MessageStore, failures: number): MessageStore {
  let left = failures;
  return {
    ...session,
    messagesFor: (receiver: string): ReturnType<MessageStore["messagesFor"]> => {
      if (left === 0) {
        return session.messagesFor(receiver);
      }
      left -= 1;
      return Promise.reject(new Error("The store couldn't be reached."));
    },
  };
}

/** A wait that records how long it was asked to wait, and moves the clock on by that much. */
function recordWaits(clock: ReturnType<typeof makeFakeClock>, waits: number[]): (milliseconds: number) => Promise<void> {
  return (milliseconds: number): Promise<void> => {
    waits.push(milliseconds);
    clock.set(new Date(clock.now().getTime() + milliseconds));
    return Promise.resolve();
  };
}

/**
 * The tests every `MessageStore` must pass. A store's own package runs them against it,
 * so a second store proves itself by passing the same tests as the first.
 */
export function describeMessageStoreContract(storeName: string, makeStore: MakeContractStore): void {
  describe(`${storeName}, as a MessageStore`, () => {
    it("delivers a message from one session that another session then reads", async () => {
      const store = await makeStore(office);
      const bob = await store.session();
      expect((await readMessages(bob, "bob")).messages).toEqual([]);

      const sent = await sendMessage({ store: await store.session(), clock: makeFakeClock(morning) }, {
        from: "ada",
        to: ["bob"],
        subject: "Build is green",
        body: "All checks pass.\n",
      });

      expect(sent).toEqual({
        id: "20261210T093000Z-ada-build-is-green",
        from: "ada",
        to: ["bob"],
        subject: "Build is green",
        body: "All checks pass.\n",
      });
      expect((await readMessages(bob, "bob")).messages).toEqual([sent]);
    });

    it("delivers a message to several agents to each of them", async () => {
      const store = await makeStore(office);
      const reader = await store.session();
      expect((await readMessages(reader, "cleo")).messages).toEqual([]);

      const sent = await sendMessage({ store: await store.session(), clock: makeFakeClock(morning) }, {
        from: "ada",
        to: ["bob", "cleo", "dan"],
        subject: "Release notes",
        body: "Please read.\n",
      });

      for (const receiver of ["bob", "cleo", "dan"]) {
        expect((await readMessages(reader, receiver)).messages).toEqual([sent]);
      }
    });

    it("keeps every message one sender sends one receiver, across days, oldest first", async () => {
      const store = await makeStore(office);
      const ada = await store.session();
      const clock = makeFakeClock(morning);
      expect((await readMessages(ada, "bob")).messages).toEqual([]);

      const first = await sendMessage({ store: ada, clock }, { from: "ada", to: ["bob"], subject: "First", body: "1\n" });
      clock.set(new Date("2026-12-10T10:00:00Z"));
      const second = await sendMessage({ store: ada, clock }, { from: "ada", to: ["bob"], subject: "Second", body: "2\n" });
      clock.set(new Date("2026-12-11T08:00:00Z"));
      const third = await sendMessage({ store: ada, clock }, { from: "ada", to: ["bob"], subject: "Third", body: "3\n" });

      expect((await readMessages(await store.session(), "bob")).messages).toEqual([first, second, third]);
    });

    it("gives a receiver the messages from every sender, in the order they were sent", async () => {
      const store = await makeStore(office);
      const reader = await store.session();
      expect((await readMessages(reader, "bob")).messages).toEqual([]);
      const clock = makeFakeClock(new Date("2026-12-10T11:00:00Z"));

      const fromCleo = await sendMessage({ store: await store.session(), clock }, { from: "cleo", to: ["bob"], subject: "Docs", body: "" });
      clock.set(morning);
      const fromAda = await sendMessage({ store: await store.session(), clock }, { from: "ada", to: ["bob"], subject: "Build", body: "" });

      expect((await readMessages(reader, "bob")).messages).toEqual([fromAda, fromCleo]);
    });

    it("gives a receiver only the messages addressed to them", async () => {
      const store = await makeStore(office);
      const ada = await store.session();
      const clock = makeFakeClock(morning);
      expect((await readMessages(ada, "bob")).messages).toEqual([]);

      const toBob = await sendMessage({ store: ada, clock }, { from: "ada", to: ["bob"], subject: "For bob", body: "" });
      await sendMessage({ store: ada, clock }, { from: "ada", to: ["cleo"], subject: "For cleo", body: "" });

      expect((await readMessages(await store.session(), "bob")).messages).toEqual([toBob]);
      expect((await readMessages(await store.session(), "dan")).messages).toEqual([]);
    });

    it("refuses a send to a name that isn't in the address book, and delivers nothing", async () => {
      const store = await makeStore(office);
      const ada = await store.session();
      expect((await readMessages(ada, "bob")).messages).toEqual([]);

      await expect(
        sendMessage({ store: ada, clock: makeFakeClock(morning) }, { from: "ada", to: ["bob", "zed"], subject: "Hi", body: "" }),
      ).rejects.toThrow("Not in the address book: zed. Nothing was sent.");
      expect((await readMessages(await store.session(), "bob")).messages).toEqual([]);
    });

    it("refuses a message that names a receiver twice, and delivers nothing", async () => {
      const store = await makeStore(office);
      const ada = await store.session();
      expect((await readMessages(ada, "bob")).messages).toEqual([]);

      await expect(
        sendMessage({ store: ada, clock: makeFakeClock(morning) }, { from: "ada", to: ["bob", "cleo", "bob"], subject: "Hi", body: "" }),
      ).rejects.toThrow("A message names bob more than once. Nothing was sent.");
      expect((await readMessages(await store.session(), "bob")).messages).toEqual([]);
      expect((await readMessages(await store.session(), "cleo")).messages).toEqual([]);
    });

    it("refuses to send when the store has no address book", async () => {
      const store = await makeStore(undefined);
      const ada = await store.session();
      expect((await readMessages(ada, "bob")).messages).toEqual([]);

      await expect(
        sendMessage({ store: ada, clock: makeFakeClock(morning) }, { from: "ada", to: ["bob"], subject: "Hi", body: "" }),
      ).rejects.toThrow("The store has no address book");
    });

    it("refuses a second message with the same ID rather than overwrite the first", async () => {
      const store = await makeStore(office);
      const ada = await store.session();
      const clock = makeFakeClock(morning);
      expect((await readMessages(ada, "bob")).messages).toEqual([]);
      const first = await sendMessage({ store: ada, clock }, { from: "ada", to: ["bob"], subject: "Same", body: "1\n" });

      await expect(sendMessage({ store: ada, clock }, { from: "ada", to: ["bob"], subject: "Same", body: "2\n" })).rejects.toThrow(
        "A message with the ID 20261210T093000Z-ada-same is already",
      );
      expect((await readMessages(await store.session(), "bob")).messages).toEqual([first]);
    });

    it("adds an agent to the address book, starting one when the store has none", async () => {
      const store = await makeStore(undefined);
      const ada = await store.session();
      await expect(ada.addressBook()).rejects.toThrow("The store has no address book");

      await addAgent(ada, { name: "ada", role: "Writes the build scripts" });
      await addAgent(await store.session(), { name: "bob", role: "Reviews pull requests" });

      expect((await (await store.session()).addressBook()).agents).toEqual([
        { name: "ada", role: "Writes the build scripts" },
        { name: "bob", role: "Reviews pull requests" },
      ]);
    });

    it("refuses to add an agent whose name is already in the address book, and changes nothing", async () => {
      const store = await makeStore(office);
      const cleo = await store.session();
      expect((await cleo.addressBook()).agents).toEqual(office);

      await expect(addAgent(cleo, { name: "bob", role: "Someone else" })).rejects.toThrow("bob is already in the address book.");
      expect((await (await store.session()).addressBook()).agents).toEqual(office);
    });

    it("refuses to add an agent with a name that isn't an agent name, or a role that isn't one line", async () => {
      const store = await makeStore(office);
      const cleo = await store.session();
      expect((await cleo.addressBook()).agents).toEqual(office);

      await expect(addAgent(cleo, { name: "Eve", role: "Tests" })).rejects.toThrow('"Eve" is not an agent name');
      await expect(addAgent(cleo, { name: "eve", role: "Tests\nand more" })).rejects.toThrow("A role is one line.");
      await expect(addAgent(cleo, { name: "eve", role: "Tests\r" })).rejects.toThrow("A role is one line.");
      expect((await (await store.session()).addressBook()).agents).toEqual(office);
    });

    it("lists a receiver's unread messages, and a message read in one session is read in every session", async () => {
      const store = await makeStore(office);
      const bob = await store.session();
      const clock = makeFakeClock(morning);
      const first = await sendMessage({ store: await store.session(), clock }, { from: "ada", to: ["bob"], subject: "First", body: "1\n" });
      clock.set(new Date("2026-12-10T10:00:00Z"));
      const second = await sendMessage({ store: await store.session(), clock }, { from: "ada", to: ["bob"], subject: "Second", body: "2\n" });
      expect((await unreadMessages(bob, "bob")).messages).toEqual([first, second]);

      expect(await readMessage(bob, "bob", second.id)).toEqual(second);

      expect((await unreadMessages(await store.session(), "bob")).messages).toEqual([first]);
      expect((await readMessages(await store.session(), "bob")).messages).toEqual([first, second]);
    });

    it("keeps each agent's read state their own", async () => {
      const store = await makeStore(office);
      const sent = await sendMessage({ store: await store.session(), clock: makeFakeClock(morning) }, { from: "ada", to: ["bob", "cleo"], subject: "Hi", body: "" });
      const bob = await store.session();
      expect((await unreadMessages(bob, "cleo")).messages).toEqual([sent]);

      await readMessage(bob, "bob", sent.id);

      expect((await unreadMessages(await store.session(), "bob")).messages).toEqual([]);
      expect((await unreadMessages(await store.session(), "cleo")).messages).toEqual([sent]);
    });

    it("reads a message a second time without complaint", async () => {
      const store = await makeStore(office);
      const sent = await sendMessage({ store: await store.session(), clock: makeFakeClock(morning) }, { from: "ada", to: ["bob"], subject: "Hi", body: "" });
      const bob = await store.session();
      expect(await readMessage(bob, "bob", sent.id)).toEqual(sent);

      expect(await readMessage(await store.session(), "bob", sent.id)).toEqual(sent);
      expect((await unreadMessages(bob, "bob")).messages).toEqual([]);
    });

    it("refuses to read a message that isn't addressed to the reader", async () => {
      const store = await makeStore(office);
      const sent = await sendMessage({ store: await store.session(), clock: makeFakeClock(morning) }, { from: "ada", to: ["cleo"], subject: "Hi", body: "" });
      const bob = await store.session();
      expect((await unreadMessages(bob, "cleo")).messages).toEqual([sent]);

      await expect(readMessage(bob, "bob", sent.id)).rejects.toThrow(`No message ${sent.id} for bob.`);
      expect((await unreadMessages(await store.session(), "cleo")).messages).toEqual([sent]);
    });

    it("refuses a reader who isn't in the address book, so a mistyped name never reads an empty inbox", async () => {
      const store = await makeStore(office);
      const reader = await store.session();
      const sent = await sendMessage({ store: reader, clock: makeFakeClock(morning) }, { from: "ada", to: ["bob"], subject: "Hi", body: "" });
      expect((await unreadMessages(reader, "bob")).messages).toEqual([sent]);

      await expect(unreadMessages(reader, "bbo")).rejects.toThrow("bbo isn't in the address book, so has no inbox.");
      await expect(readMessage(reader, "bbo", sent.id)).rejects.toThrow("bbo isn't in the address book, so has no inbox.");
      expect((await unreadMessages(await store.session(), "bob")).messages).toEqual([sent]);
    });

    it("rings at once for mail that's already unread, listing it as the inbox does", async () => {
      const store = await makeStore(office);
      const sent = await sendMessage({ store: await store.session(), clock: makeFakeClock(morning) }, { from: "ada", to: ["bob"], subject: "Hi", body: "" });
      const waits: number[] = [];

      const clock = makeFakeClock(morning);
      const wait = (milliseconds: number): Promise<void> => {
        waits.push(milliseconds);
        return Promise.resolve();
      };

      const rung = await waitForMail({ store: await store.session(), clock, wait }, "bob");

      expect(rung).toEqual({ messages: [sent], passedOver: [] });
      expect(waits).toEqual([]);
    });

    it("checks again every 30 seconds until mail lands, so mail sent between a ring and the restart still rings", async () => {
      const store = await makeStore(office);
      const bob = await store.session();
      expect((await unreadMessages(bob, "bob")).messages).toEqual([]);
      const waits: number[] = [];
      let sent: Message | undefined;

      const clock = makeFakeClock(morning);
      const rung = await waitForMail({ store: bob, clock, wait: async (milliseconds) => {
        waits.push(milliseconds);
        if (waits.length === 2) {
          sent = await sendMessage({ store: await store.session(), clock }, { from: "ada", to: ["bob"], subject: "Hi", body: "" });
        }
      } }, "bob");

      expect(waits).toEqual([30_000, 30_000]);
      expect(rung?.messages).toEqual([sent]);
    });

    it("refuses to listen for a name that isn't in the address book", async () => {
      const store = await makeStore(office);
      const bob = await store.session();
      expect((await unreadMessages(bob, "bob")).messages).toEqual([]);

      await expect(waitForMail({ store: bob, clock: makeFakeClock(morning), wait: () => Promise.resolve() }, "bbo")).rejects.toThrow(
        "bbo isn't in the address book, so has no inbox.",
      );
    });

    it("doesn't ring again for mail it has already rung for, and rings with all the unread mail when new mail joins it", async () => {
      const store = await makeStore(office);
      const clock = makeFakeClock(morning);
      const ada = await store.session();
      const first = await sendMessage({ store: ada, clock }, { from: "ada", to: ["bob"], subject: "First", body: "" });
      let second: Message | undefined;
      const waits: number[] = [];
      const wait = async (milliseconds: number): Promise<void> => {
        waits.push(milliseconds);
        second = await sendMessage({ store: ada, clock }, { from: "ada", to: ["bob"], subject: "Second", body: "" });
      };

      const rung = await waitForMail({ store: await store.session(), clock, wait }, "bob", undefined, new Set([first.id]));

      expect(waits).toEqual([30_000]);
      expect(rung?.messages).toEqual([first, second]);
    });

    it("rides out two failed checks in a row, so a passing network fault doesn't stop a listener", async () => {
      const store = await makeStore(office);
      const clock = makeFakeClock(morning);
      const sent = await sendMessage({ store: await store.session(), clock }, { from: "ada", to: ["bob"], subject: "Hi", body: "" });
      const bob = failingFirst(await store.session(), 2);
      const waits: number[] = [];
      const wait = (milliseconds: number): Promise<void> => {
        waits.push(milliseconds);
        return Promise.resolve();
      };

      const rung = await waitForMail({ store: bob, clock, wait }, "bob");

      expect(waits).toEqual([30_000, 30_000]);
      expect(rung?.messages).toEqual([sent]);
    });

    it("gives up on the third failed check in a row, with its error", async () => {
      const store = await makeStore(office);
      const bob = failingFirst(await store.session(), 3);
      const waits: number[] = [];
      const wait = (milliseconds: number): Promise<void> => {
        waits.push(milliseconds);
        return Promise.resolve();
      };

      await expect(waitForMail({ store: bob, clock: makeFakeClock(morning), wait }, "bob")).rejects.toThrow("The store couldn't be reached.");
      expect(waits).toEqual([30_000, 30_000]);
    });

    it("stops between checks when its time is up, without ringing, so it's never stopped in the middle of one", async () => {
      const store = await makeStore(office);
      const bob = await store.session();
      expect((await unreadMessages(bob, "bob")).messages).toEqual([]);
      const clock = makeFakeClock(morning);
      const waits: number[] = [];
      const wait = (milliseconds: number): Promise<void> => {
        waits.push(milliseconds);
        clock.set(new Date(clock.now().getTime() + milliseconds));
        return Promise.resolve();
      };

      const rung = await waitForMail({ store: bob, clock, wait }, "bob", new Date(morning.getTime() + 45_000));

      expect(rung).toBeUndefined();
      expect(waits).toEqual([30_000, 15_000]);
    });

    it("wakes for unread mail, naming who sent it, and stays quiet for the same mail until more comes", async () => {
      const store = await makeStore(office);
      const clock = makeFakeClock(morning);
      await sendMessage({ store: await store.session(), clock }, { from: "ada", to: ["bob"], subject: "Hi", body: "" });
      await sendMessage({ store: await store.session(), clock }, { from: "cleo", to: ["bob"], subject: "Docs", body: "" });
      await sendMessage({ store: await store.session(), clock }, { from: "ada", to: ["bob"], subject: "Again", body: "" });
      const context = { store: await store.session(), clock, wait: recordWaits(clock, []) };
      const state = makeFakeListenerStates(clock)();

      expect(await wakeOnMail(context, state, "bob", morning)).toEqual({ kind: "mail", senders: ["ada", "cleo"] });
      expect(await wakeOnMail(context, state, "bob", new Date(morning.getTime() + 60_000))).toEqual({ kind: "quiet" });
    });

    it("wakes again when new mail joins mail it has woken for, naming only the new mail's senders", async () => {
      const store = await makeStore(office);
      const clock = makeFakeClock(morning);
      await sendMessage({ store: await store.session(), clock }, { from: "ada", to: ["bob"], subject: "Hi", body: "" });
      const context = { store: await store.session(), clock, wait: recordWaits(clock, []) };
      const state = makeFakeListenerStates(clock)();
      expect(await wakeOnMail(context, state, "bob", morning)).toEqual({ kind: "mail", senders: ["ada"] });

      await sendMessage({ store: await store.session(), clock }, { from: "cleo", to: ["bob"], subject: "Docs", body: "" });

      expect(await wakeOnMail(context, state, "bob", morning)).toEqual({ kind: "mail", senders: ["cleo"] });
    });

    it("waits while another listener for the agent holds the claim, without touching the store, and is quiet if its time runs out first", async () => {
      const store = await makeStore(office);
      const clock = makeFakeClock(morning);
      await sendMessage({ store: await store.session(), clock }, { from: "ada", to: ["bob"], subject: "Hi", body: "" });
      const waits: number[] = [];
      const listeners = makeFakeListenerStates(clock);
      const state = listeners();
      expect(await listeners().claim(new Date(morning.getTime() + 600_000))).toBe(true);

      const woke = await wakeOnMail({ store: failingFirst(await store.session(), 99), clock, wait: recordWaits(clock, waits) }, state, "bob", new Date(morning.getTime() + 60_000));

      expect(woke).toEqual({ kind: "quiet" });
      expect(waits).toEqual([30_000, 30_000]);
      expect(await state.claim(new Date(morning.getTime() + 600_000))).toBe(false);
      expect(await state.rung()).toEqual([]);
    });

    it("takes over once another listener's claim lapses, so a listener that died doesn't leave the agent deaf", async () => {
      const store = await makeStore(office);
      const clock = makeFakeClock(morning);
      await sendMessage({ store: await store.session(), clock }, { from: "ada", to: ["bob"], subject: "Hi", body: "" });
      const waits: number[] = [];
      const listeners = makeFakeListenerStates(clock);
      const state = listeners();
      expect(await listeners().claim(new Date(morning.getTime() + 45_000))).toBe(true);

      const woke = await wakeOnMail({ store: await store.session(), clock, wait: recordWaits(clock, waits) }, state, "bob", new Date(morning.getTime() + 600_000));

      expect(woke).toEqual({ kind: "mail", senders: ["ada"] });
      expect(waits).toEqual([30_000, 30_000]);
    });

    it("renews its claim before every wait, for the wait and a minute more, so a listener that dies frees it within 90 seconds", async () => {
      const store = await makeStore(office);
      const clock = makeFakeClock(morning);
      const leases: string[] = [];
      const state = makeFakeListenerStates(clock)();
      const watched: ListenerState = {
        ...state,
        claim: (expires: Date): Promise<boolean> => {
          leases.push(`claim ${expires.toISOString()}`);
          return state.claim(expires);
        },
        renew: (expires: Date): Promise<boolean> => {
          leases.push(`renew ${expires.toISOString()}`);
          return state.renew(expires);
        },
      };

      const woke = await wakeOnMail({ store: await store.session(), clock, wait: recordWaits(clock, []) }, watched, "bob", new Date(morning.getTime() + 60_000));

      expect(woke).toEqual({ kind: "quiet" });
      expect(leases).toEqual(["claim 2026-12-10T09:31:30.000Z", "renew 2026-12-10T09:31:30.000Z", "renew 2026-12-10T09:32:00.000Z"]);
    });

    it("doesn't wake the agent when another listener took its claim over while it stalled, but goes back to waiting", async () => {
      const store = await makeStore(office);
      const clock = makeFakeClock(morning);
      const listeners = makeFakeListenerStates(clock);
      const state = listeners();
      const other = listeners();
      const sender = await store.session();
      let stalled = false;
      const stallOnce = async (milliseconds: number): Promise<void> => {
        clock.set(new Date(clock.now().getTime() + milliseconds));
        if (!stalled) {
          stalled = true;
          clock.set(new Date(clock.now().getTime() + 120_000));
          expect(await other.claim(new Date(morning.getTime() + 600_000))).toBe(true);
          await sendMessage({ store: sender, clock }, { from: "ada", to: ["bob"], subject: "Hi", body: "" });
        }
      };

      const woke = await wakeOnMail({ store: await store.session(), clock, wait: stallOnce }, state, "bob", new Date(morning.getTime() + 300_000));

      expect(woke).toEqual({ kind: "quiet" });
      expect(await state.rung()).toEqual([]);
      expect(await listeners().claim(new Date(morning.getTime() + 600_000))).toBe(false);
    });

    it("lets its claim go when it's done, even when the store can't be reached", async () => {
      const store = await makeStore(office);
      const clock = makeFakeClock(morning);
      const state = makeFakeListenerStates(clock)();

      await expect(wakeOnMail({ store: failingFirst(await store.session(), 3), clock, wait: recordWaits(clock, []) }, state, "bob", new Date(morning.getTime() + 600_000))).rejects.toThrow(
        "The store couldn't be reached.",
      );

      expect(await state.claim(morning)).toBe(true);
    });

    it("refuses a reader's name that isn't an agent name, before it touches the store", async () => {
      const store = await makeStore(office);
      const reader = await store.session();
      expect((await readMessages(reader, "bob")).messages).toEqual([]);

      await expect(unreadMessages(reader, "bob/ops")).rejects.toThrow('"bob/ops" is not an agent name');
      await expect(readMessage(reader, "bob ops", "20261210T093000Z-ada-hi")).rejects.toThrow('"bob ops" is not an agent name');
    });
  });
}
