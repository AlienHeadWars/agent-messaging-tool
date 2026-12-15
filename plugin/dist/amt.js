#!/usr/bin/env node

// apps/cli/bin/amt.js
import { mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import process from "node:process";
import { join as join2 } from "node:path";
import { text } from "node:stream/consumers";
import { setTimeout as sleep } from "node:timers/promises";

// apps/cli/dist/run-amt.js
import { parseArgs } from "node:util";

// packages/core/dist/check-agent-name.js
var AGENT_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
function isAgentName(name) {
  return AGENT_NAME.test(name);
}
function checkAgentName(name) {
  if (!isAgentName(name)) {
    throw new Error(`${JSON.stringify(name)} is not an agent name: use lowercase letters, digits and single hyphens.`);
  }
}

// packages/core/dist/check-role.js
function checkRole(role) {
  if (/[\r\n]/.test(role)) {
    throw new Error("A role is one line.");
  }
}

// packages/core/dist/add-agent.js
async function addAgent(store, agent) {
  checkAgentName(agent.name);
  checkRole(agent.role);
  await store.addAgent(agent);
}

// packages/core/dist/parse-address-book.js
var NOT_A_LIST = "The address book must be a list of agents, each with a name and a role.";
var NOT_AN_AGENT = "This is not an agent: it needs a name and a role.";
function parseAddressBook(text2) {
  const agents2 = [];
  const passedOver = [];
  for (const [index, entry] of readAddressBookEntries(text2).entries()) {
    try {
      agents2.push(readAgent(entry));
    } catch (error) {
      passedOver.push({ where: whereIs(entry, index), reason: error.message });
    }
  }
  return { agents: agents2, passedOver };
}
function readAddressBookEntries(text2) {
  const entries = readJson(text2);
  if (!Array.isArray(entries)) {
    throw new Error(NOT_A_LIST);
  }
  return entries;
}
function readJson(text2) {
  try {
    return JSON.parse(text2);
  } catch (error) {
    throw new Error(`The address book isn't valid JSON: ${error.message}`, { cause: error });
  }
}
function readAgent(entry) {
  const { name, role } = fieldsOf(entry);
  if (typeof name !== "string" || typeof role !== "string") {
    throw new Error(NOT_AN_AGENT);
  }
  checkAgentName(name);
  return { name, role };
}
function whereIs(entry, index) {
  const { name } = fieldsOf(entry);
  return typeof name === "string" && isAgentName(name) ? `entry ${index + 1} (${name})` : `entry ${index + 1}`;
}
function fieldsOf(entry) {
  return typeof entry === "object" && entry !== null ? entry : {};
}

// packages/core/dist/add-to-address-book.js
function addToAddressBook(text2, agent) {
  if (parseAddressBook(text2).agents.some((known) => known.name === agent.name)) {
    throw new Error(`${agent.name} is already in the address book.`);
  }
  return `${JSON.stringify([...readAddressBookEntries(text2), agent], null, 2)}
`;
}

// packages/core/dist/check-reader.js
async function checkReader(store, reader) {
  checkAgentName(reader);
  const { agents: agents2, passedOver } = await store.addressBook();
  if (!agents2.some((agent) => agent.name === reader)) {
    const skipped = passedOver.map((entry) => ` It passed over ${entry.where}: ${entry.reason}`);
    throw new Error(`${reader} isn't in the address book, so has no inbox.${skipped.join("")}`);
  }
}

// packages/core/dist/format-address-book.js
function formatAddressBook({ agents: agents2, passedOver }) {
  const lines = agents2.map((agent) => `${agent.name}: ${agent.role}`);
  for (const skipped of passedOver) {
    lines.push(`Passed over ${skipped.where}: ${skipped.reason}`);
  }
  return `${lines.join("\n")}
`;
}

// packages/core/dist/format-inbox.js
function formatInbox({ messages, passedOver }) {
  const lines = messages.map((message) => `${message.id}  from ${message.from}  ${message.subject}`);
  if (lines.length === 0) {
    lines.push("No unread messages.");
  }
  for (const skipped of passedOver) {
    lines.push(`Passed over ${skipped.where}: ${skipped.reason}`);
  }
  return `${lines.join("\n")}
`;
}

// packages/core/dist/check-message.js
function checkMessage(message) {
  if (/[\r\n]/.test(message.subject)) {
    throw new Error("The subject must be one line.");
  }
  if (message.to.length === 0) {
    throw new Error("A message needs at least one receiver.");
  }
  for (const name of [message.from, ...message.to]) {
    checkAgentName(name);
  }
  checkNoRepeats(message.to);
}
function checkNoRepeats(receivers) {
  const repeated = receivers.find((name, index) => receivers.indexOf(name) !== index);
  if (repeated !== void 0) {
    throw new Error(`A message names ${repeated} more than once. Nothing was sent.`);
  }
}

// packages/core/dist/format-message.js
function formatMessage(message) {
  checkMessage(message);
  const header = [
    "---",
    `id: ${message.id}`,
    `from: ${message.from}`,
    `to: [${message.to.join(", ")}]`,
    `subject: ${message.subject}`,
    "---"
  ];
  return `${header.join("\n")}
${message.body}`;
}

// packages/core/dist/message-id.js
var SLUG_LENGTH = 40;
function makeMessageId(sentAt, from, subject) {
  const time = sentAt.toISOString().replace(/\.\d{3}Z$/, "Z").replaceAll("-", "").replaceAll(":", "");
  return `${time}-${from}-${slugOf(subject)}`;
}
function slugOf(subject) {
  const slug = subject.toLowerCase().replaceAll(/[^a-z0-9]+/g, "-").slice(0, SLUG_LENGTH).replaceAll(/^-+|-+$/g, "");
  return slug === "" ? "message" : slug;
}
function messageDay(id) {
  return `${id.slice(0, 4)}-${id.slice(4, 6)}-${id.slice(6, 8)}`;
}

// packages/core/dist/parse-message.js
var MESSAGE = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/;
var RECEIVERS = /^\[.*\]$/;
var FIELD_SEPARATOR = ": ";
function parseMessage(text2) {
  const parts = MESSAGE.exec(text2);
  if (parts === null) {
    throw new Error("This is not a message: no header.");
  }
  const [, header = "", body = ""] = parts;
  const fields = readFields(header);
  const message = {
    id: field(fields, "id"),
    from: field(fields, "from"),
    to: readReceivers(field(fields, "to")),
    subject: field(fields, "subject"),
    body
  };
  for (const name of [message.from, ...message.to]) {
    checkAgentName(name);
  }
  return message;
}
function readFields(header) {
  const fields = /* @__PURE__ */ new Map();
  for (const line of header.split("\n")) {
    const separator = line.indexOf(FIELD_SEPARATOR);
    if (separator === -1) {
      throw new Error(`This is not a message: header line "${line}" has no field name.`);
    }
    fields.set(line.slice(0, separator), line.slice(separator + FIELD_SEPARATOR.length));
  }
  return fields;
}
function field(fields, name) {
  const value = fields.get(name);
  if (value === void 0) {
    throw new Error(`This is not a message: no ${name}.`);
  }
  return value;
}
function readReceivers(value) {
  if (!RECEIVERS.test(value)) {
    throw new Error("This is not a message: to must be a list such as [bob, cleo].");
  }
  return value.slice(1, -1).split(", ");
}

// packages/core/dist/printable.js
var CONTROL = /[^\P{Cc}\t\n]|[\u202a-\u202e\u2066-\u2069]/gu;
function printable(text2) {
  return text2.replaceAll("\r\n", "\n").replace(CONTROL, (control) => `\\u${control.charCodeAt(0).toString(16).padStart(4, "0")}`);
}

// packages/core/dist/read-messages.js
async function readMessages(store, receiver) {
  const inbox2 = await store.messagesFor(receiver);
  return { ...inbox2, messages: [...inbox2.messages].sort((first, second) => first.id.localeCompare(second.id)) };
}

// packages/core/dist/read-message.js
async function readMessage(store, receiver, id) {
  await checkReader(store, receiver);
  const { messages } = await readMessages(store, receiver);
  const message = messages.find((candidate) => candidate.id === id);
  if (message === void 0) {
    throw new Error(`No message ${id} for ${receiver}.`);
  }
  await store.markSeen(receiver, id);
  return message;
}

// packages/core/dist/check-receivers.js
function checkReceivers(addressBook, receivers) {
  const known = new Set(addressBook.map((agent) => agent.name));
  const unknown = receivers.filter((name) => !known.has(name));
  if (unknown.length > 0) {
    throw new Error(`Not in the address book: ${unknown.join(", ")}. Nothing was sent.`);
  }
}

// packages/core/dist/send-message.js
async function sendMessage(context, draft) {
  const message = { id: makeMessageId(context.clock.now(), draft.from, draft.subject), ...draft };
  checkMessage(message);
  checkReceivers((await context.store.addressBook()).agents, message.to);
  await context.store.deliver(message);
  return message;
}

// packages/core/dist/unread-messages.js
async function unreadMessages(store, receiver) {
  await checkReader(store, receiver);
  return listUnread(store, receiver);
}
async function listUnread(store, receiver) {
  const inbox2 = await readMessages(store, receiver);
  const seen = new Set(await store.seen(receiver));
  return { ...inbox2, messages: inbox2.messages.filter((message) => !seen.has(message.id)) };
}

// packages/core/dist/wait-for-mail.js
var CHECK_EVERY_MS = 3e4;
var MAX_FAILED_CHECKS = 3;
async function waitForMail(context, reader, until, alreadyRung = /* @__PURE__ */ new Set()) {
  await checkReader(context.store, reader);
  const check = checker(context.store, reader);
  for (; ; ) {
    const inbox2 = await check();
    if (rings(inbox2, alreadyRung)) {
      return inbox2;
    }
    const left = timeLeft(context.clock, until);
    if (left <= 0) {
      return void 0;
    }
    await context.wait(Math.min(CHECK_EVERY_MS, left));
  }
}
function rings(inbox2, alreadyRung) {
  return inbox2 !== void 0 && inbox2.messages.some((message) => !alreadyRung.has(message.id));
}
function timeLeft(clock, until) {
  return until === void 0 ? CHECK_EVERY_MS : until.getTime() - clock.now().getTime();
}
function checker(store, reader) {
  let failures = 0;
  return async () => {
    try {
      const inbox2 = await listUnread(store, reader);
      failures = 0;
      return inbox2;
    } catch (error) {
      failures += 1;
      if (failures === MAX_FAILED_CHECKS) {
        throw error;
      }
      return void 0;
    }
  };
}

// packages/core/dist/wake-on-mail.js
var LEASE_MS = CHECK_EVERY_MS + 6e4;
async function wakeOnMail(context, state, reader, until) {
  for (; ; ) {
    if (!await claimWhenFree(context, state, until)) {
      return { kind: "quiet" };
    }
    const wake2 = await listenWhileHeld(context, state, reader, until);
    if (wake2 !== void 0) {
      return wake2;
    }
  }
}
async function listenWhileHeld(context, state, reader, until) {
  try {
    const renewing = {
      ...context,
      // A renewal that finds the claim lost is left alone here: the listener finds out before it wakes anyone.
      wait: async (milliseconds) => {
        await state.renew(lease(context.clock));
        await context.wait(milliseconds);
      }
    };
    const rung = new Set(await state.rung());
    const inbox2 = await waitForMail(renewing, reader, until, rung);
    if (inbox2 === void 0) {
      return { kind: "quiet" };
    }
    if (!await state.renew(lease(context.clock))) {
      return void 0;
    }
    await state.setRung(inbox2.messages.map((message) => message.id));
    return { kind: "mail", senders: newSenders(inbox2, rung) };
  } finally {
    await state.release();
  }
}
async function claimWhenFree(context, state, until) {
  for (; ; ) {
    if (await state.claim(lease(context.clock))) {
      return true;
    }
    const left = until.getTime() - context.clock.now().getTime();
    if (left <= 0) {
      return false;
    }
    await context.wait(Math.min(CHECK_EVERY_MS, left));
  }
}
function lease(clock) {
  return new Date(clock.now().getTime() + LEASE_MS);
}
function newSenders(inbox2, rung) {
  return [...new Set(inbox2.messages.filter((message) => !rung.has(message.id)).map((message) => message.from))];
}

// packages/git-store/dist/agent-copy.js
import { createHash } from "node:crypto";
import { join } from "node:path";
function agentCopy(copies2, store, agent) {
  return join(copies2, createHash("sha256").update(`${store}
${agent}`).digest("hex").slice(0, 16));
}

// packages/git-store/dist/run-git.js
async function runGit(git, args, input) {
  const result = await git.run(args, input);
  if (result.exitCode !== 0) {
    throw new Error(`git ${args.join(" ")} failed: ${result.stderr.trim()}`);
  }
  return result.stdout;
}

// packages/git-store/dist/read-tree.js
async function readTree(git, commit) {
  const listing = await runGit(git, ["ls-tree", "-z", commit]);
  return listing.split("\0").filter((line) => line !== "").map((line) => {
    const tab = line.indexOf("	");
    const objectStart = line.lastIndexOf(" ", tab) + 1;
    return { name: line.slice(tab + 1), type: line.slice(line.indexOf(" ") + 1, objectStart - 1), object: line.slice(objectStart, tab), line };
  });
}

// packages/git-store/dist/store-ref.js
function storeRef(branch) {
  return `refs/store/${branch}`;
}

// packages/git-store/dist/commit-file.js
async function readBranchTip(git, branch) {
  const commit = (await runGit(git, ["for-each-ref", "--format=%(objectname)", storeRef(branch)])).trim();
  return { branch, commit, entries: commit === "" ? [] : await readTree(git, commit) };
}
async function commitFile(git, tip, fileName, text2, author) {
  const blob = (await runGit(git, ["hash-object", "-w", "--stdin"], text2)).trim();
  const kept = tip.entries.filter((entry) => entry.name !== fileName).map((entry) => entry.line);
  const lines = [...kept, `100644 blob ${blob}	${fileName}`];
  const tree = (await runGit(git, ["mktree", "-z"], lines.map((line) => `${line}\0`).join(""))).trim();
  const identity = ["-c", `user.name=${author}`, "-c", `user.email=${author}@agent-messaging-tool.invalid`];
  const parents = tip.commit === "" ? [] : ["-p", tip.commit];
  const commit = await runGit(git, [...identity, "commit-tree", "--no-gpg-sign", tree, ...parents, "-m", fileName]);
  return { branch: tip.branch, commit: commit.trim() };
}

// packages/git-store/dist/push-commits.js
var LOST_RACE = /cannot lock ref '[^']+': (?:is at [0-9a-f]+ but expected|reference already exists)/;
async function pushCommits(copy, commits) {
  const refspecs = commits.map((pending) => `${pending.commit}:refs/heads/${pending.branch}`);
  const result = await copy.git.run(["push", "--atomic", "--porcelain", copy.store, ...refspecs]);
  if (result.exitCode === 0) {
    return true;
  }
  if (result.stdout.includes("	[rejected]") || LOST_RACE.test(result.stderr)) {
    return false;
  }
  throw new Error(`git push failed: ${result.stdout.trim()} ${result.stderr.trim()}`);
}

// packages/git-store/dist/update-copy.js
var STORE_BRANCHES = "+refs/heads/*:refs/store/*";
var LOCKED = /cannot lock ref|could not lock config file/;
var MAX_ATTEMPTS = 3;
var STALLED = [
  ["http.lowSpeedLimit", "1000"],
  ["http.lowSpeedTime", "30"]
];
async function updateCopy(copy) {
  if (copy.store.startsWith("-")) {
    throw new Error(`The store "${copy.store}" can't start with "-".`);
  }
  await retryWhileLocked(() => makeAndFetch(copy));
}
async function retryWhileLocked(action) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await action();
      return;
    } catch (error) {
      if (attempt === MAX_ATTEMPTS || !LOCKED.test(error.message)) {
        throw error;
      }
    }
  }
}
async function makeAndFetch(copy) {
  if ((await copy.git.run(["rev-parse", "--git-dir"])).exitCode !== 0) {
    await runGit(copy.git, ["init", "--bare", "--quiet"]);
    for (const [key, value] of STALLED) {
      await runGit(copy.git, ["config", key, value]);
    }
  }
  await runGit(copy.git, ["fetch", "--quiet", "--prune", "--no-tags", copy.store, STORE_BRANCHES]);
}

// packages/git-store/dist/push-with-retry.js
var MAX_ATTEMPTS2 = 3;
async function pushWithRetry(copy, makeCommits, gaveUp) {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS2; attempt += 1) {
    await updateCopy(copy);
    const commits = await makeCommits();
    if (commits.length === 0 || await pushCommits(copy, commits)) {
      return;
    }
  }
  throw new Error(gaveUp);
}

// packages/git-store/dist/read-address-book.js
async function readAddressBookText(git) {
  const meta = storeRef("meta");
  const found = await runGit(git, ["for-each-ref", "--format=%(objectname)", meta]);
  if (found === "") {
    throw new Error("The store has no address book: add agents.json to its meta branch.");
  }
  return runGit(git, ["show", `${meta}:agents.json`]);
}

// packages/git-store/dist/add-agent-to-store.js
async function addAgentToStore(copy, agent) {
  await pushWithRetry(copy, async () => {
    const tip = await readBranchTip(copy.git, "meta");
    const text2 = tip.commit === "" ? "[]" : await readAddressBookText(copy.git);
    return [await commitFile(copy.git, tip, "agents.json", addToAddressBook(text2, agent), agent.name)];
  }, "Couldn't add the agent: the store moved under it 3 times running. Nothing was changed.");
}

// packages/git-store/dist/check-store-url.js
function checkStoreUrl(store) {
  const url = URL.parse(store);
  if (url !== null && /^https?:$/.test(url.protocol) && `${url.username}${url.password}` !== "") {
    throw new Error("The store's URL holds a credential. Keep the store's credentials in git's credential helper, not in its URL.");
  }
}

// packages/git-store/dist/commit-message.js
async function commitMessage(git, branch, message, text2) {
  const tip = await readBranchTip(git, branch);
  const fileName = `${message.id}.md`;
  if (tip.entries.some((entry) => entry.name === fileName)) {
    throw new Error(`A message with the ID ${message.id} is already on ${branch}. Nothing was sent.`);
  }
  return commitFile(git, tip, fileName, text2, message.from);
}

// packages/git-store/dist/day-branch.js
var DAY_BRANCH = /^day\/(\d{4}-\d{2}-\d{2})\/([^/]+)\/([^/]+)$/;
function dayBranch(day, receiver, sender) {
  return `day/${day}/${receiver}/${sender}`;
}
function parseDayBranch(branch) {
  const parts = DAY_BRANCH.exec(branch);
  if (parts === null) {
    return void 0;
  }
  const [, day = "", receiver = "", sender = ""] = parts;
  return { day, receiver, sender };
}

// packages/git-store/dist/deliver-message.js
async function deliverMessage(copy, message) {
  const text2 = formatMessage(message);
  const day = messageDay(message.id);
  const makeCommits = async () => {
    const commits = [];
    for (const receiver of message.to) {
      commits.push(await commitMessage(copy.git, dayBranch(day, receiver, message.from), message, text2));
    }
    return commits;
  };
  await pushWithRetry(copy, makeCommits, "Couldn't send: the store moved under this send 3 times running. Nothing was sent.");
}

// packages/git-store/dist/read-state.js
function seenBranch(agent) {
  return `seen/${agent}`;
}
async function readSeen(copy, agent) {
  await updateCopy(copy);
  return (await readBranchTip(copy.git, seenBranch(agent))).entries.map((entry) => entry.name);
}
async function markSeen(copy, agent, id) {
  await pushWithRetry(copy, async () => {
    const tip = await readBranchTip(copy.git, seenBranch(agent));
    return tip.entries.some((entry) => entry.name === id) ? [] : [await commitFile(copy.git, tip, id, "", agent)];
  }, "Couldn't mark the message read: the store moved under it 3 times running.");
}

// packages/git-store/dist/read-store-messages.js
async function readStoreMessages(copy, receiver) {
  await updateCopy(copy);
  const listing = await runGit(copy.git, ["for-each-ref", "--format=%(refname:lstrip=2)", storeRef("day/")]);
  const branches = listing.split("\n").filter((branch) => parseDayBranch(branch)?.receiver === receiver);
  const reading = { messages: [], passedOver: [] };
  for (const branch of branches) {
    for (const entry of await readTree(copy.git, storeRef(branch))) {
      await readEntry(copy.git, `${branch}/${entry.name}`, entry, reading);
    }
  }
  return reading;
}
async function readEntry(git, where, entry, reading) {
  if (entry.type !== "blob") {
    reading.passedOver.push({ where, reason: "This is not a file." });
    return;
  }
  const text2 = await runGit(git, ["cat-file", "blob", entry.object]);
  try {
    reading.messages.push(parseMessage(text2));
  } catch (error) {
    reading.passedOver.push({ where, reason: error.message });
  }
}

// packages/git-store/dist/create-git-store.js
function createGitStore(copy) {
  checkStoreUrl(copy.store);
  return {
    deliver: (message) => deliverMessage(copy, message),
    messagesFor: (receiver) => readStoreMessages(copy, receiver),
    addressBook: async () => {
      await updateCopy(copy);
      return parseAddressBook(await readAddressBookText(copy.git));
    },
    addAgent: (agent) => addAgentToStore(copy, agent),
    seen: (agent) => readSeen(copy, agent),
    markSeen: (agent, id) => markSeen(copy, agent, id)
  };
}

// packages/git-store/dist/make-git.js
import { execFile } from "node:child_process";
var MAX_OUTPUT_BYTES = 64 * 1024 * 1024;
function makeGit(gitDirectory, program) {
  return {
    run: (args, input) => new Promise((resolve, reject) => {
      const child = execFile(program, ["--git-dir", gitDirectory, ...args], { encoding: "utf8", maxBuffer: MAX_OUTPUT_BYTES }, (error, stdout, stderr) => {
        if (error !== null && typeof error.code !== "number") {
          reject(new Error(`Could not run ${program}: ${error.message}`));
          return;
        }
        resolve({ exitCode: error === null ? 0 : Number(error.code), stdout, stderr });
      });
      child.stdin?.on("error", ignore);
      child.stdin?.end(input ?? "");
    })
  };
}
function ignore() {
}

// apps/cli/dist/file-listener-state.js
import { readFile, rm, writeFile } from "node:fs/promises";
function makeFileListenerState(prefix, clock) {
  const claimFile = `${prefix}.listening`;
  const rungFile = `${prefix}.rung`;
  let mine = "";
  const holds = async () => await readOrEmpty(claimFile) === mine;
  return {
    claim: async (expires) => {
      if (!await create(claimFile, expires) && !await takeOver(claimFile, clock, expires)) {
        return false;
      }
      mine = expires.toISOString();
      return true;
    },
    // Between the read and the write another listener could take over a lapsed claim, and the
    // agent be woken twice for the same mail. That's rare and harmless; a stricter claim isn't worth it.
    renew: async (expires) => {
      if (!await holds()) {
        return false;
      }
      mine = expires.toISOString();
      await writeFile(claimFile, mine);
      return true;
    },
    release: async () => {
      if (await holds()) {
        await rm(claimFile, { force: true });
      }
    },
    rung: async () => (await readOrEmpty(rungFile)).split("\n").filter((id) => id !== ""),
    setRung: (ids) => writeFile(rungFile, ids.join("\n"))
  };
}
async function takeOver(claimFile, clock, expires) {
  if (await held(claimFile, clock)) {
    return false;
  }
  await rm(claimFile, { force: true });
  return create(claimFile, expires);
}
async function create(claimFile, expires) {
  try {
    await writeFile(claimFile, expires.toISOString(), { flag: "wx" });
    return true;
  } catch (error) {
    if (error.code === "EEXIST") {
      return false;
    }
    throw error;
  }
}
async function held(claimFile, clock) {
  return Date.parse(await readOrEmpty(claimFile)) > clock.now().getTime();
}
async function readOrEmpty(file) {
  return readFile(file, "utf8").catch(() => "");
}

// apps/cli/dist/amt-commands.js
var NO_MAIL = 3;
var WAKE = 2;
function need(value, missing) {
  if (value === void 0) {
    throw new Error(missing);
  }
  return value;
}
function openStore(request, context) {
  return createGitStore({ git: makeGit(copyOf(request, context), "git"), store: storeOf(request, context) });
}
function storeOf(request, context) {
  const store = request.options["store"] ?? context.env["AMT_STORE"];
  return need(store === "" ? void 0 : store, "Say which store: set AMT_STORE or pass --store.");
}
function copyOf(request, context) {
  return agentCopy(context.copies, storeOf(request, context), request.options["as"] ?? context.env["AMT_AS"] ?? "");
}
function whoAmI(request, context) {
  return need(request.options["as"] ?? context.env["AMT_AS"], "Say who you are: set AMT_AS or pass --as.");
}
var agents = async (request, context) => {
  const store = openStore(request, context);
  if (request.words[1] === "add") {
    const name = need(request.words[2], "Say who to add: amt agents add <name> <role>.");
    need(request.words[3], `Say what ${name} does: amt agents add <name> <role>.`);
    await addAgent(store, { name, role: request.words.slice(3).join(" ") });
    context.write(`Added ${name}.
`);
    return;
  }
  context.write(formatAddressBook(await store.addressBook()));
};
var send = async (request, context) => {
  const store = openStore(request, context);
  const draft = {
    from: whoAmI(request, context),
    to: need(request.options["to"], "Say who it's to: pass --to.").split(",").map((name) => name.trim()),
    subject: need(request.options["subject"], "Give it a subject: pass --subject."),
    body: await context.readInput()
  };
  const message = await sendMessage({ store, clock: context.clock }, draft);
  context.write(`${message.id}
`);
};
var inbox = async (request, context) => {
  context.write(formatInbox(await unreadMessages(openStore(request, context), whoAmI(request, context))));
  return void 0;
};
var listen = async (request, context) => {
  if (request.wake) {
    return wake(request, context);
  }
  const minutes = request.options["for"];
  const until = minutes === void 0 ? void 0 : new Date(context.clock.now().getTime() + readMinutes(minutes) * 6e4);
  const mail = await waitForMail({ store: openStore(request, context), clock: context.clock, wait: context.wait }, whoAmI(request, context), until);
  if (mail === void 0) {
    context.write("No mail yet.\n");
    return NO_MAIL;
  }
  context.write(formatInbox(mail));
  return void 0;
};
async function wake(request, context) {
  const minutes = need(request.options["for"], "Say how long to listen with --wake: --for <minutes>.");
  const until = new Date(context.clock.now().getTime() + readMinutes(minutes) * 6e4);
  const reader = whoAmI(request, context);
  const state = makeFileListenerState(copyOf(request, context), context.clock);
  const woke = await wakeOnMail({ store: openStore(request, context), clock: context.clock, wait: context.wait }, state, reader, until);
  context.writeError(woke.kind === "mail" ? `amt: new mail for ${reader} from ${woke.senders.join(", ")}. Run "amt inbox --as ${reader}" to list it.
` : `amt: still listening for ${reader}; no new mail.
`);
  return WAKE;
}
function readMinutes(minutes) {
  if (!/^[1-9]\d*$/.test(minutes)) {
    throw new Error("Say how long to listen in whole minutes: --for <minutes>.");
  }
  return Number(minutes);
}
var read = async (request, context) => {
  const id = need(request.words[1], "Say which message: amt read <id>.");
  const message = await readMessage(openStore(request, context), whoAmI(request, context), id);
  context.write(formatMessage(message));
};
var commands = { agents, send, inbox, listen, read };

// apps/cli/dist/run-amt.js
var USAGE = `Usage:
  amt agents                               List the address book.
  amt agents add <name> <role>             Add an agent to it.
  amt send --to <names> --subject <text>   Send standard input as a message. Separate names with commas.
  amt inbox                                List your unread messages.
  amt read <id>                            Print a message and mark it read.
  amt listen [--for <minutes>]             Wait for unread mail, list it, and stop. With --for,
                                           stop after that long with exit code 3 if none came.
  amt listen --wake --for <minutes>        For a Claude Code hook: exit 2 to wake the agent for
                                           mail it hasn't been woken for, or when the time is up.

Settings: AMT_STORE or --store, the store's git URL or path. AMT_AS or --as, your name.
`;
var OPTIONS = {
  store: { type: "string" },
  as: { type: "string" },
  to: { type: "string" },
  subject: { type: "string" },
  for: { type: "string" },
  wake: { type: "boolean" },
  help: { type: "boolean" }
};
async function runAmt(args, terminal) {
  const context = {
    ...terminal,
    write: (text2) => {
      terminal.write(printable(text2));
    },
    writeError: (text2) => {
      terminal.writeError(printable(text2));
    }
  };
  const senseless = args.includes("--wake") ? 1 : WAKE;
  let commandLine;
  try {
    commandLine = readCommandLine(args);
  } catch (error) {
    context.writeError(`${error.message}

${USAGE}`);
    return senseless;
  }
  if (commandLine.help) {
    context.write(USAGE);
    return 0;
  }
  return runCommand(commandLine.request, context, senseless);
}
function readCommandLine(args) {
  const { values, positionals } = parseArgs({ args: [...args], options: OPTIONS, allowPositionals: true, strict: true });
  const { help, wake: wake2, ...options } = values;
  return { help: help === true, request: { words: positionals, options, wake: wake2 === true } };
}
async function runCommand(request, context, senseless) {
  const command = commands[request.words[0] ?? ""];
  if (command === void 0) {
    context.writeError(USAGE);
    return senseless;
  }
  try {
    return await command(request, context) ?? 0;
  } catch (error) {
    context.writeError(`${error.message}
`);
    return 1;
  }
}

// apps/cli/bin/amt.js
var copies = join2(homedir(), ".cache", "agent-messaging-tool");
await mkdir(copies, { recursive: true, mode: 448 });
process.exitCode = await runAmt(process.argv.slice(2), {
  env: process.env,
  // A body comes only from a pipe or a file; at a terminal there is none to wait for.
  readInput: () => process.stdin.isTTY ? Promise.resolve("") : text(process.stdin),
  write: (output) => process.stdout.write(output),
  writeError: (output) => process.stderr.write(output),
  clock: { now: () => /* @__PURE__ */ new Date() },
  wait: (milliseconds) => sleep(milliseconds),
  copies
});
