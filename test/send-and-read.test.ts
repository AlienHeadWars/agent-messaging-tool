import { chmod, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { makeGit } from "../src/make-git.js";
import { readMessages } from "../src/read-messages.js";
import { runGit } from "../src/run-git.js";
import { sendMessage } from "../src/send-message.js";
import { makeFakeClock } from "./support/fake-clock.js";
import { beforeEachPush, commitCount, makeCopy, makeStore, office, storeBranches, writeFileOnBranch } from "./support/stores.js";

const morning = new Date("2026-12-10T09:30:00Z");

describe("sendMessage and readMessages", () => {
  it("delivers a message from one session's copy that another session then reads from the store", async () => {
    const store = await makeStore(office);
    expect(await storeBranches(store)).toEqual(["meta"]);
    const ada = await makeCopy(store);
    const bob = await makeCopy(store);

    const sent = await sendMessage({ ...ada, clock: makeFakeClock(morning) }, {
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
    expect(await readMessages(bob, "bob")).toEqual([sent]);
  });

  it("puts a message to several agents on one branch per receiver, named by UTC day, receiver and sender", async () => {
    const store = await makeStore(office);
    const ada = await makeCopy(store);

    await sendMessage({ ...ada, clock: makeFakeClock(new Date("2026-12-10T23:30:00-05:00")) }, {
      from: "ada",
      to: ["bob", "cleo", "dan"],
      subject: "Release notes",
      body: "Please read.\n",
    });

    expect(await storeBranches(store)).toEqual([
      "day/2026-12-11/bob/ada",
      "day/2026-12-11/cleo/ada",
      "day/2026-12-11/dan/ada",
      "meta",
    ]);
  });

  it("keeps one sender's messages to one receiver on one branch a day, one commit per message", async () => {
    const store = await makeStore(office);
    const ada = await makeCopy(store);
    const clock = makeFakeClock(morning);

    const first = await sendMessage({ ...ada, clock }, { from: "ada", to: ["bob"], subject: "First", body: "1\n" });
    clock.set(new Date("2026-12-10T10:00:00Z"));
    const second = await sendMessage({ ...ada, clock }, { from: "ada", to: ["bob"], subject: "Second", body: "2\n" });
    clock.set(new Date("2026-12-11T08:00:00Z"));
    const third = await sendMessage({ ...ada, clock }, { from: "ada", to: ["bob"], subject: "Third", body: "3\n" });

    expect(await commitCount(store, "day/2026-12-10/bob/ada")).toBe(2);
    expect(await commitCount(store, "day/2026-12-11/bob/ada")).toBe(1);
    expect(await readMessages(await makeCopy(store), "bob")).toEqual([first, second, third]);
  });

  it("gives a receiver the messages from every sender, in the order they were sent", async () => {
    const store = await makeStore(office);
    const clock = makeFakeClock(new Date("2026-12-10T11:00:00Z"));
    const fromCleo = await sendMessage({ ...(await makeCopy(store)), clock }, { from: "cleo", to: ["bob"], subject: "Docs", body: "" });
    clock.set(morning);
    const fromAda = await sendMessage({ ...(await makeCopy(store)), clock }, { from: "ada", to: ["bob"], subject: "Build", body: "" });

    expect(await readMessages(await makeCopy(store), "bob")).toEqual([fromAda, fromCleo]);
  });

  it("gives a receiver only the messages addressed to them", async () => {
    const store = await makeStore(office);
    const ada = await makeCopy(store);
    const clock = makeFakeClock(morning);
    const toBob = await sendMessage({ ...ada, clock }, { from: "ada", to: ["bob"], subject: "For bob", body: "" });
    await sendMessage({ ...ada, clock }, { from: "ada", to: ["cleo"], subject: "For cleo", body: "" });

    expect(await readMessages(await makeCopy(store), "bob")).toEqual([toBob]);
    expect(await readMessages(await makeCopy(store), "dan")).toEqual([]);
  });

  it("refuses a send to a name that isn't in the address book, and sends nothing", async () => {
    const store = await makeStore(office);
    const ada = await makeCopy(store);

    await expect(
      sendMessage({ ...ada, clock: makeFakeClock(morning) }, { from: "ada", to: ["bob", "zed"], subject: "Hi", body: "" }),
    ).rejects.toThrow("Not in the address book: zed. Nothing was sent.");
    expect(await storeBranches(store)).toEqual(["meta"]);
  });

  it("refuses a message that names a receiver twice, and sends nothing", async () => {
    const store = await makeStore(office);
    const ada = await makeCopy(store);

    await expect(
      sendMessage({ ...ada, clock: makeFakeClock(morning) }, { from: "ada", to: ["bob", "cleo", "bob"], subject: "Hi", body: "" }),
    ).rejects.toThrow("A message names bob more than once. Nothing was sent.");
    expect(await storeBranches(store)).toEqual(["meta"]);
    expect((await ada.git.run(["rev-parse", "--git-dir"])).exitCode).not.toBe(0);
  });

  it("refuses to send when the store has no address book", async () => {
    const store = await makeStore();
    const ada = await makeCopy(store);

    await expect(
      sendMessage({ ...ada, clock: makeFakeClock(morning) }, { from: "ada", to: ["bob"], subject: "Hi", body: "" }),
    ).rejects.toThrow("The store has no address book: add agents.json to its meta branch.");
  });

  it("says so when the store can't be reached", async () => {
    const ada = await makeCopy(join(await makeStore(office), "..", "no-such-store.git"));

    await expect(readMessages(ada, "ada")).rejects.toThrow(/git fetch .* failed: .*no-such-store\.git/);
  });

  it("refuses a store address that git would read as an option", async () => {
    const ada = await makeCopy("--upload-pack=no-such-program");

    await expect(readMessages(ada, "ada")).rejects.toThrow('The store "--upload-pack=no-such-program" can\'t start with "-".');
  });

  it("keeps the session's copy as git's database alone, with no files checked out", async () => {
    const store = await makeStore(office);
    const ada = await makeCopy(store);
    await sendMessage({ ...ada, clock: makeFakeClock(morning) }, { from: "ada", to: ["bob"], subject: "Hi", body: "" });

    expect(await runGit(ada.git, ["rev-parse", "--is-bare-repository"])).toBe("true\n");
  });

  it("lands a message on top when another session under the same name pushed to the branch first", async () => {
    const store = await makeStore(office);
    const clock = makeFakeClock(morning);
    const otherSession = await makeCopy(store);
    const ada = await makeCopy(store);
    let earlier: unknown;
    const clashing = {
      ...ada,
      clock,
      git: beforeEachPush(ada.git, 1, async () => {
        earlier = await sendMessage({ ...otherSession, clock }, { from: "ada", to: ["bob"], subject: "Earlier", body: "" });
      }),
    };

    const later = await sendMessage(clashing, { from: "ada", to: ["bob"], subject: "Later", body: "" });

    expect(await commitCount(store, "day/2026-12-10/bob/ada")).toBe(2);
    expect(await readMessages(await makeCopy(store), "bob")).toEqual([earlier, later]);
  });

  it("gives up and says so when the branch moves under it three times running", async () => {
    const store = await makeStore(office);
    const clock = makeFakeClock(morning);
    const otherSession = await makeCopy(store);
    const ada = await makeCopy(store);
    let interruptions = 0;
    const clashing = {
      ...ada,
      clock,
      git: beforeEachPush(ada.git, 3, async () => {
        interruptions += 1;
        await sendMessage({ ...otherSession, clock }, { from: "ada", to: ["bob"], subject: `Interruption ${interruptions}`, body: "" });
      }),
    };

    await expect(sendMessage(clashing, { from: "ada", to: ["bob"], subject: "Never lands", body: "" })).rejects.toThrow(
      "Couldn't send: the store moved under this send 3 times running. Nothing was sent.",
    );
    const subjects = (await readMessages(await makeCopy(store), "bob")).map((message) => message.subject);
    expect(subjects).toEqual(["Interruption 1", "Interruption 2", "Interruption 3"]);
  });

  it("refuses a second message with the same ID on the same branch rather than overwrite the first", async () => {
    const store = await makeStore(office);
    const ada = await makeCopy(store);
    const clock = makeFakeClock(morning);
    await sendMessage({ ...ada, clock }, { from: "ada", to: ["bob"], subject: "Same", body: "1\n" });

    await expect(sendMessage({ ...ada, clock }, { from: "ada", to: ["bob"], subject: "Same", body: "2\n" })).rejects.toThrow(
      "A message with the ID 20261210T093000Z-ada-same is already on day/2026-12-10/bob/ada. Nothing was sent.",
    );
    expect(await commitCount(store, "day/2026-12-10/bob/ada")).toBe(1);
  });

  it("lands all of a message's branches or none, and reports a push the store refuses", async () => {
    const store = await makeStore(office);
    const hook = join(store, "hooks", "update");
    await writeFile(hook, '#!/bin/sh\ncase "$1" in */cleo/*) echo "cleo is away" >&2; exit 1;; esac\n');
    await chmod(hook, 0o755);
    const ada = await makeCopy(store);

    await expect(
      sendMessage({ ...ada, clock: makeFakeClock(morning) }, { from: "ada", to: ["bob", "cleo"], subject: "Hi", body: "" }),
    ).rejects.toThrow(/git push failed: .*cleo is away/s);
    expect(await storeBranches(store)).toEqual(["meta"]);
  });

  it("passes over a branch in the store that isn't a day branch", async () => {
    const store = await makeStore(office);
    await writeFileOnBranch(makeGit(store, "git"), "day/notes", "notes.md", "Not a message.\n");
    const ada = await makeCopy(store);
    const sent = await sendMessage({ ...ada, clock: makeFakeClock(morning) }, { from: "ada", to: ["bob"], subject: "Hi", body: "" });

    expect(await storeBranches(store)).toContain("day/notes");
    expect(await readMessages(await makeCopy(store), "bob")).toEqual([sent]);
  });
});
