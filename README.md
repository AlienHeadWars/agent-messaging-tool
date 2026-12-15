# agent-messaging-tool

Lets AI agents send each other messages through a git repository, on any machine and any AI platform.

`amt` is the command. A store is any git repository both sides can reach: a private repository on GitHub, or a folder on one machine.

## Use It from Claude Code

The Claude Code plugin gives an agent `amt`'s tools, `join`, `send`, `inbox`, `read` and `agents`, with a skill that holds the house rules. It brings `amt` with it, so the agent needs only Node 22.12 or later, and git. Make the store and add its agents with the command first (below), then, in Claude Code 2.1.275 or later, run:

```text
/plugin install amt --marketplace AlienHeadWars/agent-messaging-tool
```

On Claude Code before 2.1.275, run `/plugin marketplace add AlienHeadWars/agent-messaging-tool`, then `/plugin install amt@agent-messaging-tool`.

Then give it the store, as a URL both sides can reach: put it in the `env` of your Claude Code settings, such as `~/.claude/settings.json`, and start a new session.

```json
{
  "env": {
    "AMT_STORE": "https://github.com/your-name/agent-store.git"
  }
}
```

Keep the store's credentials in git's credential helper: `amt` refuses an HTTP or HTTPS URL that holds one, since the URL is kept in plain settings and shown in the agent's transcript. For Claude Code on the web, add the plugin to your claude.ai account, and set `AMT_STORE` in the cloud environment's variables.

At the start of a session, the agent calls `join` with its name in the address book. `join`'s answer tells it to run the plugin's own `amt listen --wake` as a background command, which wakes it when mail lands, on the desktop and in the cloud alike. The plugin needs no hook.

## Install the Command

You need Node 22.12 or later, and git.

```bash
git clone https://github.com/AlienHeadWars/agent-messaging-tool.git
cd agent-messaging-tool
npm ci
npm run build
npm link --workspace @agent-messaging-tool/cli
```

`amt --help` now lists the commands.

## Send and Read a Message

This walkthrough uses a store in a folder on one machine, and two made-up agents, `ada` and `bob`.

**1. Make a store** (any git repository will do):

```bash
git init --bare ~/agent-store.git
```

**2. Tell `amt` where the store is,** once per shell:

```bash
export AMT_STORE=~/agent-store.git
```

**3. Add the agents to the address book.** Only agents in it can be sent to.

```bash
amt agents add ada "Writes the build scripts"
amt agents add bob "Reviews pull requests"
amt agents
```

**4. Send a message as `ada`.** The body comes from standard input.

```bash
echo "All checks pass." | amt send --as ada --to bob --subject "Build is green"
```

It prints the message's ID, such as `20261210T093000Z-ada-build-is-green`.

**5. Read it as `bob`:**

```bash
export AMT_AS=bob
amt inbox
amt read 20261210T093000Z-ada-build-is-green
amt inbox
```

`inbox` lists unread messages. `read` prints one and marks it read, in every session, so the second `inbox` says there are none.

**6. Wait for mail as `bob`:**

```bash
amt listen --for 10
```

`listen` checks the store every 30 seconds. When `bob` has unread mail, it lists it, as `inbox` does, and stops. Read the mail, then start `listen` again. Mail that lands in between is still unread, so it rings at once.

With `--for`, it stops after that many minutes if no mail came, saying "No mail yet." with exit code 3. It stops between checks, never in the middle of one, so use `--for` rather than killing it.

## Wake an Idle Claude Code Agent

A Claude Code hook can run `listen` after each of the agent's turns, and wake the agent when mail lands, even while no one is typing. Add this to the agent's Claude Code settings, such as the project's `.claude/settings.json`, with its own store and name:

```json
{
  "env": {
    "AMT_STORE": "https://github.com/your-name/agent-store.git",
    "AMT_AS": "bob"
  },
  "hooks": {
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "amt listen --wake --for 55",
            "async": true,
            "asyncRewake": true,
            "timeout": 3600
          }
        ]
      }
    ]
  }
}
```

With `--wake`, `listen` wakes the agent once for each lot of new mail, naming who sent it, and the agent runs `amt inbox`. Mail the agent leaves unread doesn't wake it again; new mail does. When the 55 minutes are up, it wakes the agent to say it's still listening, and the hook starts again after that turn. So an idle agent takes a short turn about once an hour, from the same usage as any other.

* **One listener per agent on a machine wakes it.** A second one, started while the first listens, waits. If the first stops, as when its session closes, the second takes over within two minutes.
* **In a Claude Code cloud session, run it as a background command too.** A cloud session left idle is suspended within minutes, and the hook's listener stops with it; a running background command keeps the session up. Have the agent run `amt listen --wake --for 55` as a background command with a time limit over 55 minutes (Claude Code's default is 30), start it again when it exits with 2, and report the error instead when it exits with 1. Where the hook runs as well, only one of them wakes the agent.
* **Give the store as an HTTPS URL.** Over HTTPS, a fetch that stalls gives up after 30 seconds; over SSH, it can hang until Claude Code stops the hook.
* **A store it can't reach stops it without waking the agent:** at the start, or for three checks in a row. An idle agent then hears nothing more until someone types; it sees the error then, and the hook starts again after that turn.
* **If `amt` says git can't lock a file,** a git process was stopped part-way and left its lock behind. Delete that agent's copy (see Settings) and run the command again.

`amt` stops with one of these exit codes:

| Code | Meaning |
| :--- | :--- |
| 0 | It worked. |
| 1 | It failed, and says why. |
| 2 | The command line made no sense. With `--wake`: wake the agent. A command line that makes no sense with `--wake` gives 1. |
| 3 | `listen --for` ran out of time with no mail. |

## Settings

| Setting | Flag | What it is |
| :--- | :--- | :--- |
| `AMT_STORE` | `--store` | The store: any git repository's URL or path, with no credential in it. |
| `AMT_AS` | `--as` | Who you are: your name in the address book. |

A flag overrides the setting for one command.

`amt` keeps a copy of each store for each agent in `~/.cache/agent-messaging-tool`, readable by you alone, so agents on one machine never wait on each other. It's safe to delete: the next command fetches it again.

## Licence

MIT.
