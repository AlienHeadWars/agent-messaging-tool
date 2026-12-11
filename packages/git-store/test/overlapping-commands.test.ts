import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { readMessages, sendMessage, type Message } from "@agent-messaging-tool/core";
import { describe, expect, it } from "vitest";
import { office } from "../../core/test/contract/message-store-contract.js";
import { makeFakeClock } from "../../core/test/support/fake-clock.js";
import { createGitStore } from "../src/create-git-store.js";
import { makeGit } from "../src/make-git.js";
import { beatTheFirstPush, commitCount, holdLockDuring, makeCopy, makeStore, storeBranches } from "./support/stores.js";
import { makeTempFolder } from "./support/temp-folder.js";

// Sessions of one agent on one machine share a copy, and any session can push to the store
// at the same moment as another. These are the races that brings, each made to happen for
// certain with real git.

const morning = new Date("2026-12-10T09:30:00Z");
const bobFromAda = "day/2026-12-10/bob/ada";

describe("commands that overlap", () => {
  it("lands a message when another push moved its branch while the store was taking it", async () => {
    const store = await makeStore(office);
    const ada = createGitStore(await makeCopy(store));
    const clock = makeFakeClock(morning);
    await sendMessage({ store: ada, clock }, { from: "ada", to: ["bob"], subject: "First", body: "" });
    expect(await commitCount(store, bobFromAda)).toBe(1);
    await beatTheFirstPush(store);

    const second = await sendMessage({ store: ada, clock }, { from: "ada", to: ["bob"], subject: "Second", body: "" });

    // The other push replaced the branch with a commit of its own, and the second message landed on top.
    expect(await commitCount(store, bobFromAda)).toBe(2);
    expect((await readMessages(createGitStore(await makeCopy(store)), "bob")).messages).toEqual([second]);
  });

  it("lands a message when another push made its branch first, while the store was taking it", async () => {
    const store = await makeStore(office);
    await beatTheFirstPush(store);
    expect(await storeBranches(store)).toEqual(["meta"]);
    const ada = createGitStore(await makeCopy(store));

    const sent = await sendMessage({ store: ada, clock: makeFakeClock(morning) }, { from: "ada", to: ["bob"], subject: "Hi", body: "" });

    expect(await commitCount(store, bobFromAda)).toBe(2);
    expect((await readMessages(createGitStore(await makeCopy(store)), "bob")).messages).toEqual([sent]);
  });

  it("fails loudly, and leaves the store as it was, when a lock in the store never clears", async () => {
    const store = await makeStore(office);
    const ada = createGitStore(await makeCopy(store));
    await mkdir(join(store, "refs", "heads", "day", "2026-12-10", "bob"), { recursive: true });
    await writeFile(join(store, "refs", "heads", `${bobFromAda}.lock`), "");
    expect(await storeBranches(store)).toEqual(["meta"]);

    await expect(
      sendMessage({ store: ada, clock: makeFakeClock(morning) }, { from: "ada", to: ["bob"], subject: "Hi", body: "" }),
    ).rejects.toThrow(/git push failed: .*\.lock/s);
    expect(await storeBranches(store)).toEqual(["meta"]);
  });

  it("reads through a lock that another session holds on the copy for a moment", async () => {
    const store = await makeStore(office);
    const folder = join(await makeTempFolder(), "copy.git");
    const bob = { git: makeGit(folder, "git"), store };
    expect((await readMessages(createGitStore(bob), "bob")).messages).toEqual([]);
    const sent = await sendMessage({ store: createGitStore(await makeCopy(store)), clock: makeFakeClock(morning) }, { from: "ada", to: ["bob"], subject: "Hi", body: "" });
    const lock = `${join(folder, "refs", "store", ...bobFromAda.split("/"))}.lock`;

    const read = await readMessages(createGitStore({ ...bob, git: holdLockDuring(bob.git, "fetch", lock, 1) }), "bob");

    expect(read.messages).toEqual([sent]);
  });

  it("fails loudly, naming the lock, when a lock in the copy never clears", async () => {
    const store = await makeStore(office);
    const folder = join(await makeTempFolder(), "copy.git");
    const bob = { git: makeGit(folder, "git"), store };
    expect((await readMessages(createGitStore(bob), "bob")).messages).toEqual([]);
    await sendMessage({ store: createGitStore(await makeCopy(store)), clock: makeFakeClock(morning) }, { from: "ada", to: ["bob"], subject: "Hi", body: "" });
    const lock = `${join(folder, "refs", "store", ...bobFromAda.split("/"))}.lock`;

    await expect(readMessages(createGitStore({ ...bob, git: holdLockDuring(bob.git, "fetch", lock, 3) }), "bob")).rejects.toThrow(
      /cannot lock ref .*\.lock/s,
    );
  });

  it("makes the copy when another session is making it at the same moment", async () => {
    const store = await makeStore(office);
    const folder = join(await makeTempFolder(), "copy.git");
    const bob = { git: holdLockDuring(makeGit(folder, "git"), "init", join(folder, "config.lock"), 1), store };

    expect(await readMessages(createGitStore(bob), "bob")).toEqual({ messages: [], passedOver: [] });
  });

  it("loses no message when sessions of one agent send at once through one copy, and every send that fails says so", async () => {
    const store = await makeStore(office);
    const folder = join(await makeTempFolder(), "copy.git");
    const clock = makeFakeClock(morning);
    const sessions = ["One", "Two", "Three", "Four"].map((subject) => ({ subject, store: createGitStore({ git: makeGit(folder, "git"), store }) }));

    const outcomes = await Promise.allSettled(
      sessions.map((session) => sendMessage({ store: session.store, clock }, { from: "ada", to: ["bob"], subject: session.subject, body: "" })),
    );

    const sent = outcomes.flatMap((outcome) => (outcome.status === "fulfilled" ? [outcome.value] : []));
    // Each attempt has one winner, so a send always lands: a run where none did would prove nothing.
    expect(sent.length).toBeGreaterThan(0);
    const received = (await readMessages(createGitStore(await makeCopy(store)), "bob")).messages;
    expect(received.map((message: Message) => message.subject).sort()).toEqual(sent.map((message) => message.subject).sort());
    for (const outcome of outcomes) {
      if (outcome.status === "rejected") {
        expect(outcome.reason).toBeInstanceOf(Error);
      }
    }
  });
});
