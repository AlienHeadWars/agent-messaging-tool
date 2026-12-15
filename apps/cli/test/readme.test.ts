import { execFile } from "node:child_process";
import { readdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import { makeFakeClock, type FakeClock } from "../../../packages/core/test/support/fake-clock.js";
import { makeGit } from "../../../packages/git-store/src/make-git.js";
import { writeFileOnBranch } from "../../../packages/git-store/test/support/stores.js";
import { makeTempFolder } from "../../../packages/git-store/test/support/temp-folder.js";
import { runAmt, type AmtContext } from "../src/run-amt.js";

// Each test is one step of the README's walkthrough, so the README stays a promise.

interface Run {
  readonly exitCode: number;
  readonly out: string;
  readonly err: string;
}

interface Shell {
  /** The folder this shell's `amt` keeps its store copies in. */
  readonly copies: string;
  amt(args: readonly string[], input?: string): Promise<Run>;
}

/** Stands in for waiting: it can move the shell's clock on, and send mail meanwhile. */
type Wait = (milliseconds: number, clock: FakeClock) => Promise<void>;

// A wait no test asked for fails loudly, so a command that waits by mistake can't pass.
const noWait: Wait = () => Promise.reject(new Error("This test didn't expect amt to wait."));

async function makeShell(env: Record<string, string>, wait: Wait = noWait): Promise<Shell> {
  const copies = await makeTempFolder();
  const clock = makeFakeClock(new Date("2026-12-10T09:30:00Z"));
  return {
    copies,
    amt: async (args: readonly string[], input = ""): Promise<Run> => {
      let out = "";
      let err = "";
      const context: AmtContext = {
        env,
        readInput: (): Promise<string> => Promise.resolve(input),
        write: (text: string): void => {
          out += text;
        },
        writeError: (text: string): void => {
          err += text;
        },
        clock,
        wait: (milliseconds: number): Promise<void> => wait(milliseconds, clock),
        copies,
      };
      const exitCode = await runAmt(args, context);
      return { exitCode, out, err };
    },
  };
}

// README step 1: make a store.
async function makeStore(): Promise<string> {
  const store = join(await makeTempFolder(), "agent-store.git");
  await promisify(execFile)("git", ["init", "--bare", "--quiet", store]);
  return store;
}

// README step 3, on a fresh store from steps 1 and 2.
async function storeWithAgents(): Promise<string> {
  const store = await makeStore();
  const shell = await makeShell({ AMT_STORE: store });
  await shell.amt(["agents", "add", "ada", "Writes the build scripts"]);
  await shell.amt(["agents", "add", "bob", "Reviews pull requests"]);
  return store;
}

describe("the README's walkthrough", () => {
  it("adds agents to a new store's address book and lists them (step 3)", async () => {
    const shell = await makeShell({ AMT_STORE: await makeStore() });
    expect(await shell.amt(["agents"])).toMatchObject({ exitCode: 1, err: expect.stringContaining("no address book") as unknown });

    expect(await shell.amt(["agents", "add", "ada", "Writes the build scripts"])).toEqual({ exitCode: 0, out: "Added ada.\n", err: "" });
    expect(await shell.amt(["agents", "add", "bob", "Reviews pull requests"])).toEqual({ exitCode: 0, out: "Added bob.\n", err: "" });

    expect(await shell.amt(["agents"])).toEqual({
      exitCode: 0,
      out: "ada: Writes the build scripts\nbob: Reviews pull requests\n",
      err: "",
    });
  });

  it("sends a message as ada, with the body from standard input, and prints its ID (step 4)", async () => {
    const shell = await makeShell({ AMT_STORE: await storeWithAgents() });

    const sent = await shell.amt(["send", "--as", "ada", "--to", "bob", "--subject", "Build is green"], "All checks pass.\n");

    expect(sent).toEqual({ exitCode: 0, out: "20261210T093000Z-ada-build-is-green\n", err: "" });
  });

  it("lists bob's unread message, prints it and marks it read, so the inbox is then empty (step 5)", async () => {
    const store = await storeWithAgents();
    await (await makeShell({ AMT_STORE: store })).amt(["send", "--as", "ada", "--to", "bob", "--subject", "Build is green"], "All checks pass.\n");
    const bob = await makeShell({ AMT_STORE: store, AMT_AS: "bob" });

    expect(await bob.amt(["inbox"])).toEqual({ exitCode: 0, out: "20261210T093000Z-ada-build-is-green  from ada  Build is green\n", err: "" });
    expect(await bob.amt(["read", "20261210T093000Z-ada-build-is-green"])).toEqual({
      exitCode: 0,
      out: "---\nid: 20261210T093000Z-ada-build-is-green\nfrom: ada\nto: [bob]\nsubject: Build is green\n---\nAll checks pass.\n",
      err: "",
    });
    expect(await bob.amt(["inbox"])).toEqual({ exitCode: 0, out: "No unread messages.\n", err: "" });
  });

  it("waits as bob until mail lands, then lists it and stops, ready to be started again (step 6)", async () => {
    const store = await storeWithAgents();
    const ada = await makeShell({ AMT_STORE: store, AMT_AS: "ada" });
    const waits: number[] = [];
    const bob = await makeShell({ AMT_STORE: store, AMT_AS: "bob" }, async (milliseconds) => {
      waits.push(milliseconds);
      await ada.amt(["send", "--to", "bob", "--subject", "Build is green"], "All checks pass.\n");
    });

    expect(await bob.amt(["listen"])).toEqual({ exitCode: 0, out: "20261210T093000Z-ada-build-is-green  from ada  Build is green\n", err: "" });
    expect(waits).toEqual([30_000]);
    expect(await bob.amt(["listen"])).toEqual({ exitCode: 0, out: "20261210T093000Z-ada-build-is-green  from ada  Build is green\n", err: "" });
    expect(waits).toEqual([30_000]);
  });

  it("stops after --for minutes with no mail, saying so, with exit code 3", async () => {
    const waits: number[] = [];
    const bob = await makeShell({ AMT_STORE: await storeWithAgents(), AMT_AS: "bob" }, (milliseconds, clock) => {
      waits.push(milliseconds);
      clock.set(new Date(clock.now().getTime() + milliseconds));
      return Promise.resolve();
    });

    expect(await bob.amt(["listen", "--for", "1"])).toEqual({ exitCode: 3, out: "No mail yet.\n", err: "" });
    expect(waits).toEqual([30_000, 30_000]);
  });

  it("wakes an idle agent once for each lot of new mail, naming who sent it, with exit code 2 (Hooks)", async () => {
    const store = await storeWithAgents();
    const ada = await makeShell({ AMT_STORE: store, AMT_AS: "ada" });
    await ada.amt(["send", "--to", "bob", "--subject", "Hi"], "");
    const bob = await makeShell({ AMT_STORE: store, AMT_AS: "bob" }, (milliseconds, clock) => {
      clock.set(new Date(clock.now().getTime() + milliseconds));
      return Promise.resolve();
    });

    const woken = { exitCode: 2, out: "", err: 'amt: new mail for bob from ada. Run "amt inbox --as bob" to list it.\n' };
    expect(await bob.amt(["listen", "--wake", "--for", "1"])).toEqual(woken);
    expect(await bob.amt(["listen", "--wake", "--for", "1"])).toEqual({ exitCode: 2, out: "", err: "amt: still listening for bob; no new mail.\n" });
    await ada.amt(["send", "--to", "bob", "--subject", "Again"], "");
    expect(await bob.amt(["listen", "--wake", "--for", "1"])).toEqual(woken);
  });

  it("waits while another listener for the same agent on the same machine listens, so only one wakes for new mail (Hooks)", async () => {
    const store = await storeWithAgents();
    const ada = await makeShell({ AMT_STORE: store, AMT_AS: "ada" });
    let waits = 0;
    let second: Run | undefined;
    const shell: { bob?: Shell } = {};
    shell.bob = await makeShell({ AMT_STORE: store, AMT_AS: "bob" }, async (milliseconds, clock) => {
      waits += 1;
      if (waits === 1) {
        second = await shell.bob?.amt(["listen", "--wake", "--for", "1"]);
      } else if (waits === 2) {
        await ada.amt(["send", "--to", "bob", "--subject", "Hi"], "");
      }
      clock.set(new Date(clock.now().getTime() + milliseconds));
    });

    const first = await shell.bob.amt(["listen", "--wake", "--for", "1"]);

    expect(second).toEqual({ exitCode: 2, out: "", err: "amt: still listening for bob; no new mail.\n" });
    expect(first).toEqual({ exitCode: 2, out: "", err: 'amt: new mail for bob from ada. Run "amt inbox --as bob" to list it.\n' });
  });

  it("takes over within two minutes from a listener that stopped without letting its claim go, as when its session closed (Hooks)", async () => {
    const store = await storeWithAgents();
    const ada = await makeShell({ AMT_STORE: store, AMT_AS: "ada" });
    const waits: number[] = [];
    const bob = await makeShell({ AMT_STORE: store, AMT_AS: "bob" }, (milliseconds, clock) => {
      waits.push(milliseconds);
      clock.set(new Date(clock.now().getTime() + milliseconds));
      return Promise.resolve();
    });
    await ada.amt(["send", "--to", "bob", "--subject", "Hi"], "");
    expect(await bob.amt(["listen", "--wake", "--for", "1"])).toMatchObject({ exitCode: 2 });
    const record = (await readdir(bob.copies)).find((name) => name.endsWith(".rung"));
    expect(record).toBeDefined();
    // As a listener that was killed leaves it: renewed at its last check, for 90 seconds.
    await writeFile(join(bob.copies, (record ?? "").replace(/\.rung$/, ".listening")), new Date("2026-12-10T09:31:30Z").toISOString());
    await ada.amt(["send", "--to", "bob", "--subject", "Again"], "");

    expect(await bob.amt(["listen", "--wake", "--for", "55"])).toEqual({ exitCode: 2, out: "", err: 'amt: new mail for bob from ada. Run "amt inbox --as bob" to list it.\n' });
    expect(waits).toEqual([30_000, 30_000, 30_000]);
  });

  it("fails without waking anyone when the store goes out of reach for three checks in a row (Hooks)", async () => {
    const store = await storeWithAgents();
    const waits: number[] = [];
    const bob = await makeShell({ AMT_STORE: store, AMT_AS: "bob" }, async (milliseconds) => {
      waits.push(milliseconds);
      if (waits.length === 1) {
        await rename(store, `${store}.gone`);
      }
    });

    expect(await bob.amt(["listen", "--wake", "--for", "50"])).toMatchObject({ exitCode: 1, out: "" });
    expect(waits).toEqual([30_000, 30_000, 30_000]);
  });

  it("fails at once, without waking anyone, when the store can't be reached as it starts, so a mistyped store is quick to find (Hooks)", async () => {
    const bob = await makeShell({ AMT_STORE: join(await makeTempFolder(), "no-such-store.git"), AMT_AS: "bob" });

    expect(await bob.amt(["listen", "--wake", "--for", "50"])).toMatchObject({ exitCode: 1, out: "" });
  });

  it("needs --for with --wake, so a hook's listener always ends", async () => {
    const bob = await makeShell({ AMT_STORE: await storeWithAgents(), AMT_AS: "bob" });

    expect(await bob.amt(["listen", "--wake"])).toEqual({ exitCode: 1, out: "", err: "Say how long to listen with --wake: --for <minutes>.\n" });
  });

  it("refuses a command line it can't read with exit code 1 under --wake, so a broken hook can't wake the agent again and again", async () => {
    const bob = await makeShell({ AMT_STORE: await storeWithAgents(), AMT_AS: "bob" });

    expect(await bob.amt(["listen", "--wake", "--fro", "50"])).toMatchObject({ exitCode: 1, out: "" });
    expect(await bob.amt(["lisen", "--wake", "--for", "50"])).toMatchObject({ exitCode: 1, out: "" });
  });

  it("gives a hook in its Hooks section that wakes for mail, and that Claude Code won't stop before the listener's time is up (Hooks)", async () => {
    const readme = await readFile(new URL("../../../README.md", import.meta.url), "utf8");
    const snippet = /## Wake an Idle Claude Code Agent[\s\S]*?```json\r?\n([\s\S]*?)```/.exec(readme)?.[1];
    const settings = JSON.parse(snippet ?? "") as { env: Record<string, string>; hooks: { Stop: [{ hooks: [{ command: string; async: boolean; asyncRewake: boolean; timeout: number }] }] } };
    const hook = settings.hooks.Stop[0].hooks[0];
    const [command, ...args] = hook.command.split(" ");
    const minutes = Number(args.at(-1));
    expect({ command, async: hook.async, asyncRewake: hook.asyncRewake }).toEqual({ command: "amt", async: true, asyncRewake: true });
    expect(hook.timeout).toBeGreaterThan(minutes * 60 + 150);
    expect(Object.keys(settings.env).sort()).toEqual(["AMT_AS", "AMT_STORE"]);

    const store = await storeWithAgents();
    await (await makeShell({ AMT_STORE: store, AMT_AS: "ada" })).amt(["send", "--to", "bob", "--subject", "Hi"], "");
    const bob = await makeShell({ AMT_STORE: store, AMT_AS: "bob" });

    expect(await bob.amt(args)).toMatchObject({ exitCode: 2, err: expect.stringContaining("new mail for bob from ada") as unknown });
  });

  it("refuses a store whose URL holds a credential, as the plugin's install section says (Use It from Claude Code)", async () => {
    const ada = await makeShell({ AMT_STORE: "https://ada-token@git.example.invalid/team/store.git", AMT_AS: "ada" });

    expect(await ada.amt(["inbox"])).toEqual({
      exitCode: 1,
      out: "",
      err: "The store's URL holds a credential. Keep the store's credentials in git's credential helper, not in its URL.\n",
    });
  });

  it("refuses a --for that isn't a whole number of minutes", async () => {
    const bob = await makeShell({ AMT_STORE: await storeWithAgents(), AMT_AS: "bob" });

    for (const minutes of ["0", "1.5", "soon"]) {
      expect(await bob.amt(["listen", "--for", minutes])).toEqual({ exitCode: 1, out: "", err: "Say how long to listen in whole minutes: --for <minutes>.\n" });
    }
  });

  it("doesn't ring for a file it can only pass over, and names it when mail does ring", async () => {
    const store = await storeWithAgents();
    await writeFileOnBranch(makeGit(store, "git"), "day/2026-12-10/bob/cleo", "notes.md", "Not a message.\n");
    const ada = await makeShell({ AMT_STORE: store, AMT_AS: "ada" });
    const bob = await makeShell({ AMT_STORE: store, AMT_AS: "bob" }, async () => {
      await ada.amt(["send", "--to", "bob", "--subject", "Hi"], "");
    });

    expect(await bob.amt(["listen"])).toEqual({
      exitCode: 0,
      out: "20261210T093000Z-ada-hi  from ada  Hi\nPassed over day/2026-12-10/bob/cleo/notes.md: This is not a message: no header.\n",
      err: "",
    });
  });

  it("sends to several agents with a comma-separated --to, spaces allowed", async () => {
    const store = await storeWithAgents();
    const ada = await makeShell({ AMT_STORE: store, AMT_AS: "ada" });

    expect((await ada.amt(["send", "--to", "bob, ada", "--subject", "All hands"], "Noon.\n")).exitCode).toBe(0);

    expect((await ada.amt(["inbox"])).out).toBe("20261210T093000Z-ada-all-hands  from ada  All hands\n");
    expect((await ada.amt(["inbox", "--as", "bob"])).out).toBe("20261210T093000Z-ada-all-hands  from ada  All hands\n");
  });

  it("lets a flag override a setting for one command (Settings)", async () => {
    const store = await storeWithAgents();
    const shell = await makeShell({ AMT_STORE: join(store, "no-such-store.git"), AMT_AS: "ada" });

    expect((await shell.amt(["agents", "--store", store])).out).toBe("ada: Writes the build scripts\nbob: Reviews pull requests\n");
    expect((await shell.amt(["inbox", "--store", store, "--as", "bob"])).out).toBe("No unread messages.\n");
  });

  it("names a file the inbox passed over, after the unread messages", async () => {
    const store = await storeWithAgents();
    await writeFileOnBranch(makeGit(store, "git"), "day/2026-12-10/bob/cleo", "notes.md", "Not a message.\n");
    const bob = await makeShell({ AMT_STORE: store, AMT_AS: "bob" });

    expect(await bob.amt(["inbox"])).toEqual({
      exitCode: 0,
      out: "No unread messages.\nPassed over day/2026-12-10/bob/cleo/notes.md: This is not a message: no header.\n",
      err: "",
    });
  });

  it("names an address book entry it passed over, after the agents", async () => {
    const store = await makeStore();
    const handEdited = [{ name: "ada", role: "Writes the build scripts" }, { name: "Dan", role: "Runs the release" }, { name: "eve" }];
    await writeFileOnBranch(makeGit(store, "git"), "meta", "agents.json", JSON.stringify(handEdited));
    const shell = await makeShell({ AMT_STORE: store });

    expect(await shell.amt(["agents"])).toEqual({
      exitCode: 0,
      out:
        "ada: Writes the build scripts\n" +
        'Passed over entry 2: "Dan" is not an agent name: use lowercase letters, digits and single hyphens.\n' +
        "Passed over entry 3 (eve): This is not an agent: it needs a name and a role.\n",
      err: "",
    });
  });

  it("keeps a copy of the store for each agent, so agents on one machine never share git's locks (Settings)", async () => {
    const shell = await makeShell({ AMT_STORE: await storeWithAgents() });
    expect(await readdir(shell.copies)).toEqual([]);

    expect((await shell.amt(["inbox", "--as", "ada"])).exitCode).toBe(0);
    expect(await readdir(shell.copies)).toHaveLength(1);
    expect((await shell.amt(["send", "--as", "ada", "--to", "bob", "--subject", "Hi"])).exitCode).toBe(0);
    expect(await readdir(shell.copies)).toHaveLength(1);
    expect((await shell.amt(["inbox", "--as", "bob"])).exitCode).toBe(0);

    expect(await readdir(shell.copies)).toHaveLength(2);
  });

  it("refuses to read for a name that isn't in the address book, so a typo in AMT_AS never looks like an empty inbox", async () => {
    const shell = await makeShell({ AMT_STORE: await storeWithAgents(), AMT_AS: "bbo" });

    expect(await shell.amt(["inbox"])).toEqual({ exitCode: 1, out: "", err: "bbo isn't in the address book, so has no inbox.\n" });
  });

  it("says which entries the address book passed over when it refuses a reader, so a broken entry of their own is easy to find", async () => {
    const store = await makeStore();
    const handEdited = [{ name: "ada", role: "Writes the build scripts" }, { name: "eve" }];
    await writeFileOnBranch(makeGit(store, "git"), "meta", "agents.json", JSON.stringify(handEdited));
    const eve = await makeShell({ AMT_STORE: store, AMT_AS: "eve" });

    expect(await eve.amt(["inbox"])).toEqual({
      exitCode: 1,
      out: "",
      err: "eve isn't in the address book, so has no inbox. It passed over entry 2 (eve): This is not an agent: it needs a name and a role.\n",
    });
  });

  it("prints another agent's text with its control characters escaped, so a message can't take over the terminal", async () => {
    const store = await storeWithAgents();
    const ada = await makeShell({ AMT_STORE: store, AMT_AS: "ada" });
    const bob = await makeShell({ AMT_STORE: store, AMT_AS: "bob" });
    expect((await ada.amt(["send", "--to", "bob", "--subject", "Hi\u001b[2J"], "Line one\r\n\u001b]0;owned\u0007\n")).exitCode).toBe(0);

    expect((await bob.amt(["inbox"])).out).toBe("20261210T093000Z-ada-hi-2j  from ada  Hi\\u001b[2J\n");
    expect((await bob.amt(["read", "20261210T093000Z-ada-hi-2j"])).out).toBe(
      "---\nid: 20261210T093000Z-ada-hi-2j\nfrom: ada\nto: [bob]\nsubject: Hi\\u001b[2J\n---\nLine one\n\\u001b]0;owned\\u0007\n",
    );
  });

  it("says what's missing when there's no store or no name", async () => {
    const shell = await makeShell({});

    expect(await shell.amt(["agents"])).toEqual({ exitCode: 1, out: "", err: "Say which store: set AMT_STORE or pass --store.\n" });
    expect(await (await makeShell({ AMT_STORE: "" })).amt(["agents"])).toEqual({ exitCode: 1, out: "", err: "Say which store: set AMT_STORE or pass --store.\n" });
    expect(await shell.amt(["inbox", "--store", await makeStore()])).toEqual({
      exitCode: 1,
      out: "",
      err: "Say who you are: set AMT_AS or pass --as.\n",
    });
  });

  it("says what's missing from a command", async () => {
    const shell = await makeShell({ AMT_STORE: await storeWithAgents(), AMT_AS: "ada" });

    expect((await shell.amt(["agents", "add"])).err).toBe("Say who to add: amt agents add <name> <role>.\n");
    expect((await shell.amt(["agents", "add", "eve"])).err).toBe("Say what eve does: amt agents add <name> <role>.\n");
    expect((await shell.amt(["send", "--subject", "Hi"])).err).toBe("Say who it's to: pass --to.\n");
    expect((await shell.amt(["send", "--to", "bob"])).err).toBe("Give it a subject: pass --subject.\n");
    expect((await shell.amt(["read"])).err).toBe("Say which message: amt read <id>.\n");
  });

  it("lists the commands for --help, for a command it doesn't know, and for no command", async () => {
    const shell = await makeShell({});

    const help = await shell.amt(["--help"]);
    expect(help.exitCode).toBe(0);
    expect(help.out).toContain("amt send --to <names> --subject <text>");

    const unknown = await shell.amt(["fly"]);
    expect(unknown.exitCode).toBe(2);
    expect(unknown.err).toContain("amt send --to <names> --subject <text>");

    const nothing = await shell.amt([]);
    expect(nothing.exitCode).toBe(2);
    expect(nothing.err).toContain("amt send --to <names> --subject <text>");
  });

  it("refuses an option it doesn't know, or one without its value, with the usage", async () => {
    const shell = await makeShell({});

    const typo = await shell.amt(["send", "--subjet", "Hi"]);
    expect(typo.exitCode).toBe(2);
    expect(typo.err).toContain("Unknown option '--subjet'");
    expect(typo.err).toContain("amt send --to <names> --subject <text>");

    const bare = await shell.amt(["send", "--to"]);
    expect(bare.exitCode).toBe(2);
    expect(bare.err).toContain("Option '--to <value>' argument missing");
  });

  it("refuses a send to a name that isn't in the address book, and says why", async () => {
    const shell = await makeShell({ AMT_STORE: await storeWithAgents(), AMT_AS: "ada" });

    expect(await shell.amt(["send", "--to", "zed", "--subject", "Hi"], "")).toEqual({
      exitCode: 1,
      out: "",
      err: "Not in the address book: zed. Nothing was sent.\n",
    });
  });
});
