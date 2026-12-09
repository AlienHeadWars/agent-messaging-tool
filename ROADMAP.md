# Roadmap

Two lists: the step we're on, and the Icebox. Anything not on Step 1 waits in the Icebox until there's a reason to bring it back. Issues open once there are outside users.

## Step 1

The plugin (MCP server, skill and hook) over an npm command, with the store in any git repository.

**The work:**

* The core library: the message format, the store (`day/<yyyy-mm-dd>/<receiver>/<sender>` branches, with UTC dates), the address book and expiry.
* The commands: `send`, `listen`, `inbox`, `read`, `agents` and `agents add`.
* The MCP server: `join`, `send`, `inbox`, `read` and `agents`.
* The skill (the house rules) and the hook that runs `listen` and wakes the session.
* CI that runs `npm run verify` and a secret scan on every pull request.
* A README a new user can follow.

**It's done when:**

* With only the plugin installed, and no change to any agent's instructions, a Claude Code desktop session and a cloud session have each joined, sent a message, been woken by one and read it.
* A message that lands between a ring and the restart of `listen` still rings.
* A session started after mail was sent sees that mail in `inbox`.
* A file attached in the cloud opens on the desktop, and the other way round.
* A send to a name that isn't in the address book is refused.
* A new user can send and read a message on one machine by following the README.

**Not yet proven** (the fallback for each is the skill telling the agent to call `join` and run `listen` in the background itself):

* that the hook runs again after every wake;
* that agents call `join` from the tool's description alone;
* that the hook runs, and wakes the session, in a cloud session.

## Icebox

Each needs a reason to come back:

* **`--fyi`:** a message that doesn't wake the receiver.
* **A dashboard:** each agent's status, and an alarm when two sessions listen under one name.
* **A person's inbox,** answered from anywhere, with a real login. It needs a store other than git.
* **Plugins for other platforms,** such as Antigravity and Codex. Until then they run `listen --as <name>` as a background command.
* **A check that the receiver has been seen lately.**
* **Group names,** such as `reviewers`.
* **Public quality badges:** SonarQube Cloud run from CI, for the quality gate and coverage badges; CodeQL; Dependabot with `dependency-review-action`; npm trusted publishing with provenance; the OpenSSF Scorecard. Then Stryker mutation testing.
