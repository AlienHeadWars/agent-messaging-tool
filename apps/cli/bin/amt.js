#!/usr/bin/env node
import { mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import process from "node:process";
import { join } from "node:path";
import { text } from "node:stream/consumers";
import { setTimeout as sleep } from "node:timers/promises";
import { runAmt } from "../dist/run-amt.js";

// The copies hold every message this user has received, so they live in the user's own
// folder, readable by them alone.
const copies = join(homedir(), ".cache", "agent-messaging-tool");
await mkdir(copies, { recursive: true, mode: 0o700 });

process.exitCode = await runAmt(process.argv.slice(2), {
  env: process.env,
  // A body comes only from a pipe or a file; at a terminal there is none to wait for.
  readInput: () => (process.stdin.isTTY ? Promise.resolve("") : text(process.stdin)),
  write: (output) => process.stdout.write(output),
  writeError: (output) => process.stderr.write(output),
  clock: { now: () => new Date() },
  wait: (milliseconds) => sleep(milliseconds),
  copies,
});
