# Roadmap

Two lists: the step we're on, and the Icebox. Anything not on Step 1 waits in the Icebox until there's a reason to bring it back. Issues open once there are outside users.

## Step 1

The plugin (MCP server and skill) over an npm command, with the store in any git repository.

**The work,** in the order it gives value. Each slice is usable on its own before the next starts:

1. **Done: send and read from the command line.** `amt` with `send`, `inbox`, `read`, `agents` and `agents add`, on the core library and the git store (`day/<yyyy-mm-dd>/<receiver>/<sender>` branches, with UTC dates). A README walkthrough, with a test behind each step. CI runs `npm run verify` on Linux and Windows, and a secret scan, on every pull request, in under 10 minutes.
2. **Done: wake.** `listen`, and the hook that runs it and wakes the session when mail lands. A message that lands between a ring and the restart of `listen` still rings. Commands that run at once on one machine don't fail each other, because a background `listen` overlaps every other command: each agent has its own store copy, and a read that meets a write retries.
3. **The plugin:** the MCP server (`join`, `send`, `inbox`, `read` and `agents`) and the skill (the house rules), installed as one Claude Code plugin, which brings `amt` with it. It has no hook, since a plugin's hook can't know the name a session joined as: `join` tells the agent to run `amt listen --wake` as a background command, the one way of listening that works in every session and on every platform.
4. **Attachments:** a file sent with a message, opened on the other machine.
5. **Hardening,** before anyone else's agent joins a store:
   * a check that the sender is who they say they are;
   * expiry of old day branches, which also prunes `seen/`;
   * the same order for messages sent in the same second on every machine, by a plain sort;
   * more than three sessions of one agent writing at the same moment: today the fourth fails loudly, with nothing sent or marked read;
   * a name written into the address book twice by hand is read once, and a broken entry left behind after its name is added again is easy to find.

**Proof:** each slice is used for real, by hand, before it's called done, and the line below records it. It names no project, agent or machine.

* Slice 1: a store made, two agents added, a message sent and read, by following the README on a fresh machine.
* Slice 2: a desktop session and a cloud session woke each other, and two sessions of one agent woke once for one message. In the cloud, the hook woke an idle session only while its machine was running, and a background `listen` woke one that had been idle for 16 minutes.

**Tooling:** SonarQube Cloud's automatic analysis, with the import directions declared (`core` uses nothing, `git-store` uses `core`, the applications use both). Once a pull request shows it failing a wrong-way import, and its gate is a required check, `test/package-boundaries.test.ts` goes.

**It's done when:**

* With only the plugin installed, and no change to any agent's instructions, a Claude Code desktop session and a cloud session have each joined, sent a message, been woken by one and read it. The wake comes from `listen` run as a background command, which `join` tells the agent to start.
* A message that lands between a ring and the restart of `listen` still rings.
* A session started after mail was sent sees that mail in `inbox`.
* A file attached in the cloud opens on the desktop, and the other way round.
* A send to a name that isn't in the address book is refused.
* A new user can send and read a message on one machine by following the README.

**Not yet proven** (the fallback for each is the skill telling the agent to call `join` and run `listen` in the background itself):

* that agents call `join` from the tool's description alone.

## Icebox

Each needs a reason to come back:

* **`--fyi`:** a message that doesn't wake the receiver.
* **A dashboard:** each agent's status, and an alarm when two sessions listen under one name.
* **A person's inbox,** answered from anywhere, with a real login. It needs a store other than git.
* **Plugins for other platforms,** such as Antigravity and Codex. Until then they run `listen --as <name>` as a background command.
* **A check that the receiver has been seen lately.**
* **Group names,** such as `reviewers`.
* **Public quality badges:** the SonarQube Cloud quality gate and coverage badges; CodeQL; Dependabot with `dependency-review-action`; npm trusted publishing with provenance; the OpenSSF Scorecard. Then Stryker mutation testing.
