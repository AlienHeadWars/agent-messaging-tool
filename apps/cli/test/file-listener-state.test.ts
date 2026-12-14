import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { makeFakeClock } from "../../../packages/core/test/support/fake-clock.js";
import { makeTempFolder } from "../../../packages/git-store/test/support/temp-folder.js";
import { makeFileListenerState } from "../src/file-listener-state.js";

const morning = new Date("2026-12-10T09:30:00Z");
const later = new Date("2026-12-10T10:30:00Z");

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
    expect(await readFile(`${prefix}.listening`, "utf8")).toBe(later.toISOString());
  });

  it("takes over a claim it can't read a time from", async () => {
    const prefix = join(await makeTempFolder(), "copy");
    await writeFile(`${prefix}.listening`, "not a time");

    expect(await makeFileListenerState(prefix, makeFakeClock(morning)).claim(later)).toBe(true);
  });

  it("keeps a claim its listener renews past the time it first claimed it for", async () => {
    const prefix = join(await makeTempFolder(), "copy");
    const clock = makeFakeClock(morning);
    const holder = makeFileListenerState(prefix, clock);
    expect(await holder.claim(new Date(morning.getTime() + 90_000))).toBe(true);

    clock.set(new Date(morning.getTime() + 60_000));
    expect(await holder.renew(new Date(morning.getTime() + 150_000))).toBe(true);
    clock.set(new Date(morning.getTime() + 120_000));

    expect(await makeFileListenerState(prefix, clock).claim(later)).toBe(false);
    expect(await readFile(`${prefix}.listening`, "utf8")).toBe(new Date(morning.getTime() + 150_000).toISOString());
  });

  it("won't renew a claim another listener has taken over, so a listener that stalled past its lease can't take it back", async () => {
    const prefix = join(await makeTempFolder(), "copy");
    const clock = makeFakeClock(morning);
    const stalled = makeFileListenerState(prefix, clock);
    expect(await stalled.claim(new Date(morning.getTime() + 90_000))).toBe(true);
    clock.set(new Date(morning.getTime() + 120_000));
    expect(await makeFileListenerState(prefix, clock).claim(new Date(morning.getTime() + 210_000))).toBe(true);

    expect(await stalled.renew(new Date(morning.getTime() + 210_001))).toBe(false);
    expect(await readFile(`${prefix}.listening`, "utf8")).toBe(new Date(morning.getTime() + 210_000).toISOString());
  });

  it("lets go only of its own claim, so a stalled listener can't free one another listener has taken over", async () => {
    const prefix = join(await makeTempFolder(), "copy");
    const clock = makeFakeClock(morning);
    const stalled = makeFileListenerState(prefix, clock);
    expect(await stalled.claim(new Date(morning.getTime() + 90_000))).toBe(true);
    clock.set(new Date(morning.getTime() + 120_000));
    expect(await makeFileListenerState(prefix, clock).claim(later)).toBe(true);

    await stalled.release();

    expect(await makeFileListenerState(prefix, clock).claim(later)).toBe(false);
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
