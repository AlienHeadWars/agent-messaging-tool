import { readFile, rm, writeFile } from "node:fs/promises";
import type { Clock, ListenerState } from "@agent-messaging-tool/core";

/**
 * Keeps a listener's state in two files beside the agent's copy of the store: the claim,
 * holding when it lapses and the listener's process, and the IDs of the mail it has woken
 * the agent for.
 * @param prefix The copy's folder; the files are named after it.
 * @param clock Says whether a claim has lapsed.
 * @returns The state, shared by every listener given the same prefix.
 */
export function makeFileListenerState(prefix: string, clock: Clock): ListenerState {
  const claimFile = `${prefix}.listening`;
  const rungFile = `${prefix}.rung`;
  return {
    claim: async (expires: Date): Promise<boolean> => {
      if (await create(claimFile, expires)) {
        return true;
      }
      if (await held(claimFile, clock)) {
        return false;
      }
      // Two listeners that both find a lapsed claim can both take it over, and the agent is
      // woken twice for the same mail. That's rare and harmless; a stricter claim isn't worth it.
      await rm(claimFile, { force: true });
      return create(claimFile, expires);
    },
    release: (): Promise<void> => rm(claimFile, { force: true }),
    rung: async (): Promise<string[]> => (await readOrEmpty(rungFile)).split("\n").filter((id) => id !== ""),
    setRung: (ids: readonly string[]): Promise<void> => writeFile(rungFile, ids.join("\n")),
  };
}

// Created only if it isn't there, so of two listeners starting at once, one gets the claim.
async function create(claimFile: string, expires: Date): Promise<boolean> {
  try {
    await writeFile(claimFile, `${expires.toISOString()}\n${process.pid}`, { flag: "wx" });
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") {
      return false;
    }
    throw error;
  }
}

// A claim that can't be read is treated as lapsed: whatever left it is gone. So is one whose
// listener has stopped, since a listener that's killed never lets its claim go.
async function held(claimFile: string, clock: Clock): Promise<boolean> {
  const [expires = "", listener = ""] = (await readOrEmpty(claimFile)).split("\n");
  return Date.parse(expires) > clock.now().getTime() && /^[1-9]\d*$/.test(listener) && running(Number(listener));
}

// Signal 0 only asks whether the process is there. Any error means our listener has gone:
// EPERM means the process ID now belongs to another user, whose process can't be our listener.
function running(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function readOrEmpty(file: string): Promise<string> {
  return readFile(file, "utf8").catch(() => "");
}
