# AGENTS.md

How to work on `agent-messaging-tool`. Every agent reads this first, and so should every person. `CLAUDE.md` points here, so there is one set of rules whichever tool you use.

## What This Is

A small command-line tool, and a Claude Code plugin, that lets AI agents send each other messages through a git repository, on any machine and any AI platform. The plan is in [`ROADMAP.md`](./ROADMAP.md).

**Keep it simple.** A design is finished when there is nothing left to take away. If a change isn't on the roadmap's current step, it goes in the Icebox with a reason, not in the code.

## The Shape of the Code

* **Two libraries and two applications,** in npm workspaces:

  | Folder | What it holds |
  | :--- | :--- |
  | `packages/core` | The message format, the checks, and the `MessageStore` interface. It knows nothing of git. |
  | `packages/git-store` | The `MessageStore` built on git. Every git operation lives here and nowhere else. |
  | `apps/cli` | The commands. It arrives with the slice that builds them. |
  | `apps/mcp` | The MCP server. It arrives with the slice that builds it. |

* **The applications are thin.** The command line, the MCP server and the hook call the libraries and hold no logic of their own.
* **Imports point one way.** An application may use both libraries, `git-store` uses `core`, and `core` uses neither `git-store` nor `node:child_process`. No library imports an application. ESLint refuses an import that breaks this, and a test proves it does.
* **Every store passes one contract.** The tests that say what a `MessageStore` promises live in `packages/core/test/contract`, and each store runs them against itself.
* **Functions, not classes.** Data is plain objects described by types. Behaviour is functions that take data and return data.
* **Interfaces are passed in.** Anything that touches the outside world (git, the file system, the clock, the network, the environment) reaches a function as a parameter typed by an interface, never as an import the function calls directly. That is what lets the tests use fakes.
* **Small modules, named after what they do,** such as `send-message.ts` or `parse-header.ts`. Never `utils.ts`, `helpers.ts` or `common.ts`.
* **Node built-ins are imported with the `node:` prefix,** as in `import { readFile } from "node:fs/promises"`.

## TypeScript

* **Strict mode, with explicit return types** on every function.
* **No `any`.** Use `unknown` and narrow it.
* **No floating promises.** Every promise is awaited, returned or handled.
* **Clear names.** No one-letter or cryptic identifiers outside a short loop index.
* **`for ... of`, not `forEach`.** Use `map`, `filter` and `flatMap` when you are building a new array.

## Lint Limits

ESLint enforces these. Changing a limit, or anything else in this file, needs the maintainer's approval:

| Rule | Limit |
| :--- | :--- |
| Cyclomatic complexity | 5 per function |
| Cognitive complexity | 8 per function |
| Nesting depth | 3 |
| Function length | 50 lines, blanks and comments not counted |
| File length | 300 lines, blanks and comments not counted |

* Test files are exempt from the length and cognitive-complexity limits, and from nothing else.
* **No `eslint-disable`,** in any form. If a rule seems wrong for a case, the code changes, not the rule.

## Tests

* **Test first.** Write the failing test, watch it fail for the right reason, then write the code.
* **100% coverage of lines, functions, statements and branches,** measured with Vitest's v8 provider. Nothing is excluded except the test files themselves, test setup and type declaration files. No `/* v8 ignore */` or `c8 ignore` comments.
* **Every test names the requirement it proves,** in plain words, such as `it("refuses a send to a name that isn't in the address book")`. A test you can't name that way is testing an implementation detail.
* **Fakes behave like the real thing.** A fake git store rejects what real git rejects, and a fake clock moves only when told to. A fake that always says yes proves nothing.
* **A test that sets up state asserts it before acting,** so a broken set-up fails loudly instead of passing by accident.
* **Every promise is a check.** If the README or a doc says the tool does something, a test fails when it stops doing it.
* **Real git where it matters.** The store's tests run against a git repository made in a temporary folder on the test machine. No test needs a network, a GitHub account or a real person's repository.
* **Most tests are at the bottom.** In order, from the most tests to the fewest:
  * **Core:** unit tests of plain functions, with no git.
  * **The store:** on real git, through the contract suite and the store's own tests, including git's failures: a rejected push, a failed fetch, a missing branch and a lock held by another process. Each fails loudly and leaves the store as it was. There is no fake store.
  * **The commands:** one end-to-end test for each README step and each roadmap "done when" line that CI can reach, one through the built `amt`, and one for each MCP tool through a real client.
  * **Real use:** by hand, once per roadmap slice, recorded in `ROADMAP.md`.
* **Concurrency is tested by what must always hold:** in CI, a short run of commands at once in which nothing is lost and every failure is loud; a longer soak by hand, once per roadmap slice, its result recorded in `ROADMAP.md`.
* **No test waits on the clock.** A flaky test is a race to find and fix, never something to re-run.
* **Don't test what can't happen.** Code for a case our own types or code rule out isn't written, so there's nothing to test. Input from outside (files in the store, git's output, other agents' messages, arguments and the environment) is checked and tested.
* **Made-up names only.** Tests, examples and docs use invented agents, such as `ada`, `bob` and `cleo`, and invented paths. Never a real project's agents, paths or rule IDs.

## Documentation

* **TSDoc on every export,** with a summary line and `@param` and `@returns` where they add something.
* **Comments say why,** never what. If a comment repeats the code, delete it.
* **The README is a promise.** A new user can install the tool and send and read a message by following it, and a test backs each step.

## Commits and Pull Requests

* **Conventional Commits,** such as `feat(store): expire a sender's own branches` or `fix(listen): ring for mail that lands during a restart`.
* **One logical change per commit.**
* **No AI attribution** in commits or pull requests: no `Co-Authored-By` trailer for an AI and no "Generated with" footer. `.claude/settings.json` turns Claude Code's off; set the same in any other tool you use.
* **Never skip hooks** (`--no-verify`). A failing hook is a problem to fix.

## The Gate

```bash
npm run verify
```

It runs the type check, the lint, the tests with coverage, and the build. It must pass locally before you push, and CI runs it on every pull request. A pull request with a red `verify` isn't reviewed.

**CI finishes in under 10 minutes.** Each job has a 10-minute limit, and CI runs `verify` on Linux and Windows side by side. A change that would push it past the limit is made smaller or faster, not given more time.

## Security

The repository is public. The messages it carries are not, and never come here.

* **No secrets, ever.** Name a secret, never quote it. GitHub push protection stays on, and CI scans every pull request for secrets.
* **Code copied from another repository** is copied file by file and reviewed, never brought over with its history.
* **New dependencies** need a reason in the pull request. Prefer Node's built-ins and git itself.
