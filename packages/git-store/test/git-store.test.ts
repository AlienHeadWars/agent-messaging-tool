import { chmod, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { addAgent, readMessages, sendMessage, type Message } from "@agent-messaging-tool/core";
import { describe, expect, it } from "vitest";
import { office } from "../../core/test/contract/message-store-contract.js";
import { makeFakeClock } from "../../core/test/support/fake-clock.js";
import { createGitStore } from "../src/create-git-store.js";
import { makeGit } from "../src/make-git.js";
import { runGit } from "../src/run-git.js";
import { beforeEachPush, commitCount, makeCopy, makeStore, storeBranches, writeFileOnBranch, writeFolderOnBranch } from "./support/stores.js";

const morning = new Date("2026-12-10T09:30:00Z");

describe("the git store", () => {
  it("puts a message to several agents on one branch per receiver, named by UTC day, receiver and sender", async () => {
    const store = await makeStore(office);
    expect(await storeBranches(store)).toEqual(["meta"]);
    const ada = createGitStore(await makeCopy(store));

    await sendMessage({ store: ada, clock: makeFakeClock(new Date("2026-12-10T23:30:00-05:00")) }, {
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
    expect(await storeBranches(store)).toEqual(["meta"]);
    const ada = createGitStore(await makeCopy(store));
    const clock = makeFakeClock(morning);

    await sendMessage({ store: ada, clock }, { from: "ada", to: ["bob"], subject: "First", body: "1\n" });
    clock.set(new Date("2026-12-10T10:00:00Z"));
    await sendMessage({ store: ada, clock }, { from: "ada", to: ["bob"], subject: "Second", body: "2\n" });
    clock.set(new Date("2026-12-11T08:00:00Z"));
    await sendMessage({ store: ada, clock }, { from: "ada", to: ["bob"], subject: "Third", body: "3\n" });

    expect(await commitCount(store, "day/2026-12-10/bob/ada")).toBe(2);
    expect(await commitCount(store, "day/2026-12-11/bob/ada")).toBe(1);
  });

  it("refuses a message that names a receiver twice before it touches the store or makes a copy", async () => {
    const store = await makeStore(office);
    expect(await storeBranches(store)).toEqual(["meta"]);
    const copy = await makeCopy(store);

    await expect(
      sendMessage({ store: createGitStore(copy), clock: makeFakeClock(morning) }, { from: "ada", to: ["bob", "bob"], subject: "Hi", body: "" }),
    ).rejects.toThrow("A message names bob more than once. Nothing was sent.");
    expect(await storeBranches(store)).toEqual(["meta"]);
    expect((await copy.git.run(["rev-parse", "--git-dir"])).exitCode).not.toBe(0);
  });

  it("refuses an unknown receiver without creating any branch", async () => {
    const store = await makeStore(office);
    expect(await storeBranches(store)).toEqual(["meta"]);
    const ada = createGitStore(await makeCopy(store));

    await expect(
      sendMessage({ store: ada, clock: makeFakeClock(morning) }, { from: "ada", to: ["bob", "zed"], subject: "Hi", body: "" }),
    ).rejects.toThrow("Not in the address book: zed. Nothing was sent.");
    expect(await storeBranches(store)).toEqual(["meta"]);
  });

  it("refuses a second message with the same ID without adding a commit", async () => {
    const store = await makeStore(office);
    const ada = createGitStore(await makeCopy(store));
    const clock = makeFakeClock(morning);
    await sendMessage({ store: ada, clock }, { from: "ada", to: ["bob"], subject: "Same", body: "1\n" });
    expect(await commitCount(store, "day/2026-12-10/bob/ada")).toBe(1);

    await expect(sendMessage({ store: ada, clock }, { from: "ada", to: ["bob"], subject: "Same", body: "2\n" })).rejects.toThrow(
      "A message with the ID 20261210T093000Z-ada-same is already on day/2026-12-10/bob/ada. Nothing was sent.",
    );
    expect(await commitCount(store, "day/2026-12-10/bob/ada")).toBe(1);
  });

  it("says so when the store can't be reached", async () => {
    const missing = join(await makeStore(office), "..", "no-such-store.git");
    const ada = createGitStore(await makeCopy(missing));

    await expect(readMessages(ada, "ada")).rejects.toThrow(/git fetch .* failed: .*no-such-store\.git/);
  });

  it("refuses a store address that git would read as an option", async () => {
    const ada = createGitStore(await makeCopy("--upload-pack=no-such-program"));

    await expect(readMessages(ada, "ada")).rejects.toThrow('The store "--upload-pack=no-such-program" can\'t start with "-".');
  });

  it("keeps the session's copy as git's database alone, with no files checked out", async () => {
    const store = await makeStore(office);
    const copy = await makeCopy(store);
    expect((await copy.git.run(["rev-parse", "--git-dir"])).exitCode).not.toBe(0);

    await sendMessage({ store: createGitStore(copy), clock: makeFakeClock(morning) }, { from: "ada", to: ["bob"], subject: "Hi", body: "" });

    expect(await runGit(copy.git, ["rev-parse", "--is-bare-repository"])).toBe("true\n");
  });

  it("gives up on a fetch that has stalled for 30 seconds, so a listener's check can't hang until it's killed", async () => {
    const store = await makeStore(office);
    const copy = await makeCopy(store);

    await readMessages(createGitStore(copy), "bob");

    expect(await runGit(copy.git, ["config", "http.lowSpeedLimit"])).toBe("1000\n");
    expect(await runGit(copy.git, ["config", "http.lowSpeedTime"])).toBe("30\n");
  });

  it("lands a message on top when another session under the same name pushed to the branch first", async () => {
    const store = await makeStore(office);
    expect(await storeBranches(store)).toEqual(["meta"]);
    const clock = makeFakeClock(morning);
    const otherSession = createGitStore(await makeCopy(store));
    const ada = await makeCopy(store);
    let earlier: Message | undefined;
    const clashing = createGitStore({
      ...ada,
      git: beforeEachPush(ada.git, 1, async () => {
        earlier = await sendMessage({ store: otherSession, clock }, { from: "ada", to: ["bob"], subject: "Earlier", body: "" });
      }),
    });

    const later = await sendMessage({ store: clashing, clock }, { from: "ada", to: ["bob"], subject: "Later", body: "" });

    expect(await commitCount(store, "day/2026-12-10/bob/ada")).toBe(2);
    expect((await readMessages(createGitStore(await makeCopy(store)), "bob")).messages).toEqual([earlier, later]);
  });

  it("gives up and says so when the branch moves under it three times running", async () => {
    const store = await makeStore(office);
    expect(await storeBranches(store)).toEqual(["meta"]);
    const clock = makeFakeClock(morning);
    const otherSession = createGitStore(await makeCopy(store));
    const ada = await makeCopy(store);
    let interruptions = 0;
    const clashing = createGitStore({
      ...ada,
      git: beforeEachPush(ada.git, 3, async () => {
        interruptions += 1;
        await sendMessage({ store: otherSession, clock }, { from: "ada", to: ["bob"], subject: `Interruption ${interruptions}`, body: "" });
      }),
    });

    await expect(sendMessage({ store: clashing, clock }, { from: "ada", to: ["bob"], subject: "Never lands", body: "" })).rejects.toThrow(
      "Couldn't send: the store moved under this send 3 times running. Nothing was sent.",
    );
    const subjects = (await readMessages(createGitStore(await makeCopy(store)), "bob")).messages.map((message) => message.subject);
    expect(subjects).toEqual(["Interruption 1", "Interruption 2", "Interruption 3"]);
  });

  it("lands all of a message's branches or none, and reports a push the store refuses", async () => {
    const store = await makeStore(office);
    expect(await storeBranches(store)).toEqual(["meta"]);
    const hook = join(store, "hooks", "update");
    await writeFile(hook, '#!/bin/sh\ncase "$1" in */cleo/*) echo "cleo is away" >&2; exit 1;; esac\n');
    await chmod(hook, 0o755);
    const ada = createGitStore(await makeCopy(store));

    await expect(
      sendMessage({ store: ada, clock: makeFakeClock(morning) }, { from: "ada", to: ["bob", "cleo"], subject: "Hi", body: "" }),
    ).rejects.toThrow(/git push failed: .*cleo is away/s);
    expect(await storeBranches(store)).toEqual(["meta"]);
  });

  it("adds an agent without touching the address book's other entries, even ones it can't read", async () => {
    const handEdited = [
      { name: "ada", role: "Writes the build scripts", machine: "laptop" },
      { name: "Dan", role: "Runs the release" },
      { name: "eve" },
    ];
    const store = await makeStore();
    await writeFileOnBranch(makeGit(store, "git"), "meta", "agents.json", JSON.stringify(handEdited));
    const cleo = createGitStore(await makeCopy(store));
    expect((await cleo.addressBook()).passedOver).toHaveLength(2);

    await addAgent(cleo, { name: "bob", role: "Reviews pull requests" });

    const book = await runGit(makeGit(store, "git"), ["show", "meta:agents.json"]);
    expect(JSON.parse(book)).toEqual([...handEdited, { name: "bob", role: "Reviews pull requests" }]);
  });

  it("passes over a branch in the store that isn't a day branch", async () => {
    const store = await makeStore(office);
    await writeFileOnBranch(makeGit(store, "git"), "day/notes", "notes.md", "Not a message.\n");
    expect(await storeBranches(store)).toEqual(["day/notes", "meta"]);
    const ada = createGitStore(await makeCopy(store));

    const sent = await sendMessage({ store: ada, clock: makeFakeClock(morning) }, { from: "ada", to: ["bob"], subject: "Hi", body: "" });

    expect(await readMessages(createGitStore(await makeCopy(store)), "bob")).toEqual({ messages: [sent], passedOver: [] });
  });

  it("passes over a file it can't read as a message, names it, and still gives the receiver the rest", async () => {
    const store = await makeStore(office);
    await writeFileOnBranch(makeGit(store, "git"), "day/2026-12-10/bob/cleo", "notes.md", "Not a message.\n");
    expect(await storeBranches(store)).toEqual(["day/2026-12-10/bob/cleo", "meta"]);
    const ada = createGitStore(await makeCopy(store));

    const sent = await sendMessage({ store: ada, clock: makeFakeClock(morning) }, { from: "ada", to: ["bob"], subject: "Hi", body: "" });

    expect(await readMessages(createGitStore(await makeCopy(store)), "bob")).toEqual({
      messages: [sent],
      passedOver: [{ where: "day/2026-12-10/bob/cleo/notes.md", reason: "This is not a message: no header." }],
    });
  });

  it("passes over a folder on a receiver's branch, names it, and still gives the receiver the rest", async () => {
    const store = await makeStore(office);
    await writeFolderOnBranch(makeGit(store, "git"), "day/2026-12-10/bob/cleo", "attachments", "note.md", "A note.\n");
    expect(await storeBranches(store)).toEqual(["day/2026-12-10/bob/cleo", "meta"]);
    const ada = createGitStore(await makeCopy(store));

    const sent = await sendMessage({ store: ada, clock: makeFakeClock(morning) }, { from: "ada", to: ["bob"], subject: "Hi", body: "" });

    expect(await readMessages(createGitStore(await makeCopy(store)), "bob")).toEqual({
      messages: [sent],
      passedOver: [{ where: "day/2026-12-10/bob/cleo/attachments", reason: "This is not a file." }],
    });
  });
});
