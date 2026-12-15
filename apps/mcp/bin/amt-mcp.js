#!/usr/bin/env node
import { mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { makeAmtServer } from "../dist/make-amt-server.js";

// The same folder amt uses, so an agent has one copy of the store whichever it runs.
const copies = join(homedir(), ".cache", "agent-messaging-tool");
await mkdir(copies, { recursive: true, mode: 0o700 });

// This file is the entry of the plugin's MCP bundle, which sits beside amt's own bundle.
const amt = join(dirname(fileURLToPath(import.meta.url)), "amt.js");

await makeAmtServer({ env: process.env, clock: { now: () => new Date() }, copies, amt }).connect(new StdioServerTransport());
