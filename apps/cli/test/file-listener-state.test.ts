import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { makeFakeClock } from "../../../packages/core/test/support/fake-clock.js";
import { makeTempFolder } from "../../../packages/git-store/test/support/temp-folder.js";
import { makeFileListenerState } from "../src/file-listener-state.js";

const morning = new Date("2026-12-10T09:30:00Z");
const later = new Date("2026-12-10T10:30:00Z");

/** The ID of a process that has run and exited, as a listener's would be once it was killed. */
async function stoppedProcess(): Promise<number> {
  const child = spawn(process.execPath, ["-e", ""]);
  await once(child, "exit");
  expect(child.pid).toBeGreaterThan(0);
  return child.pid ?? 0;
}

describe("a listener's state, kept in files beside the agent's copy of the store", () => {
  it("gives the claim to one listener at a time, and to the next once the first lets it go", async () => {
    const prefix = join(await makeTempFolder(), "copy");
    const clock = makeFakeClock(morning);
    const first = makeFileListenerState(prefix, clock);
    const second = makeFileListenerState(prefix, clock);

    expect(await first.claim(later)).toBe(true);
    expect(await second.claim(later)).toBe(false);
    await first.release();
    expect(await second.claim(later)).toBe(true);
  });

  it("takes over a claim whose time has passed, so a listener that died doesn't block the next", async () => {
    const prefix = join(await makeTempFolder(), "copy");
    const clock = makeFakeClock(morning);
    expect(await makeFileListenerState(prefix, clock).claim(morning)).toBe(true);

    expect(await makeFileListenerState(prefix, clock).claim(later)).toBe(true);
    expect(await readFile(`${prefix}.listening`, "utf8")).toBe(`${later.toISOString()}\n${process.pid}`);
  });

  it("takes over a claim whose listener has stopped before its time was up, so a killed listener doesn't leave the agent deaf", async () => {
    const prefix = join(await makeTempFolder(), "copy");
    const clock = makeFakeClock(morning);
    await writeFile(`${prefix}.listening`, `${later.toISOString()}\n${await stoppedProcess()}`);

    expect(await makeFileListenerState(prefix, clock).claim(later)).toBe(true);
  });

  it("takes over a claim it can't read a time and a listener's process from, and never signals a group of processes", async () => {
    const prefix = join(await makeTempFolder(), "copy");
    const state = makeFileListenerState(prefix, makeFakeClock(morning));

    for (const claim of ["not a time", later.toISOString(), `${later.toISOString()}\n0`, `${later.toISOString()}\n-1`, `${later.toISOString()}\nbob`]) {
      await writeFile(`${prefix}.listening`, claim);
      expect(await state.claim(later)).toBe(true);
      await state.release();
    }
  });

  it("fails loudly when its claim can't be written or replaced", async () => {
    const folder = await makeTempFolder();
    const clock = makeFakeClock(morning);
    const stuck = join(folder, "stuck");
    await mkdir(`${stuck}.listening`);

    await expect(makeFileListenerState(join(folder, "missing", "copy"), clock).claim(later)).rejects.toThrow(/ENOENT/);
    await expect(makeFileListenerState(stuck, clock).claim(later)).rejects.toThrow();
  });

  it("keeps the record of mail woken for from one listener to the next, empty before the first", async () => {
    const prefix = join(await makeTempFolder(), "copy");
    const clock = makeFakeClock(morning);
    expect(await makeFileListenerState(prefix, clock).rung()).toEqual([]);

    await makeFileListenerState(prefix, clock).setRung(["20261210T093000Z-ada-hi", "20261210T093000Z-cleo-docs"]);

    expect(await makeFileListenerState(prefix, clock).rung()).toEqual(["20261210T093000Z-ada-hi", "20261210T093000Z-cleo-docs"]);
    await makeFileListenerState(prefix, clock).setRung([]);
    expect(await makeFileListenerState(prefix, clock).rung()).toEqual([]);
  });
});
