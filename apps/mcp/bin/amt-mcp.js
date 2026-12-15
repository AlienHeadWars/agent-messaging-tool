#!/usr/bin/env node
import { mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { makeAmtServer } from "../dist/make-amt-server.js";

// The same folder amt uses, so an agent has one copy of the store whichever it runs.
const copies = join(homedir(), ".cache", "agent-messaging-tool");
await mkdir(copies, { recursive: true, mode: 0o700 });

await makeAmtServer({ env: process.env, clock: { now: () => new Date() }, copies }).connect(new StdioServerTransport());
