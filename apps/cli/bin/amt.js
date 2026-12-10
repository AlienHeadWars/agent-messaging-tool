#!/usr/bin/env node
import { mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import process from "node:process";
import { join } from "node:path";
import { text } from "node:stream/consumers";
import { runAmt } from "../dist/run-amt.js";

const copies = join(tmpdir(), "agent-messaging-tool");
await mkdir(copies, { recursive: true });

process.exitCode = await runAmt(process.argv.slice(2), {
  env: process.env,
  // A body comes only from a pipe or a file; at a terminal there is none to wait for.
  readInput: () => (process.stdin.isTTY ? Promise.resolve("") : text(process.stdin)),
  write: (output) => process.stdout.write(output),
  writeError: (output) => process.stderr.write(output),
  clock: { now: () => new Date() },
  copies,
});
