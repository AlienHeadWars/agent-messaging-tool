import { readFile, rm, writeFile } from "node:fs/promises";
import type { Clock, ListenerState } from "@agent-messaging-tool/core";

/**
 * Keeps a listener's state in two files beside the agent's copy of the store: the claim,
 * holding when it lapses, and the IDs of the mail it has woken the agent for.
 * @param prefix The copy's folder; the files are named after it.
 * @param clock Says whether a claim has lapsed.
 * @returns The state, shared by every listener given the same prefix.
 */
export function makeFileListenerState(prefix: string, clock: Clock): ListenerState {
  const claimFile = `${prefix}.listening`;
  const rungFile = `${prefix}.rung`;
  // The lease this listener last wrote. A later one in the file means another listener took over.
  let mine = "";
  const holds = async (): Promise<boolean> => (await readOrEmpty(claimFile)) === mine;
  return {
    claim: async (expires: Date): Promise<boolean> => {
      if (!(await create(claimFile, expires)) && !(await takeOver(claimFile, clock, expires))) {
        return false;
      }
      mine = expires.toISOString();
      return true;
    },
    // Between the read and the write another listener could take over a lapsed claim, and the
    // agent be woken twice for the same mail. That's rare and harmless; a stricter claim isn't worth it.
    renew: async (expires: Date): Promise<boolean> => {
      if (!(await holds())) {
        return false;
      }
      mine = expires.toISOString();
      await writeFile(claimFile, mine);
      return true;
    },
    release: async (): Promise<void> => {
      if (await holds()) {
        await rm(claimFile, { force: true });
      }
    },
    rung: async (): Promise<string[]> => (await readOrEmpty(rungFile)).split("\n").filter((id) => id !== ""),
    setRung: (ids: readonly string[]): Promise<void> => writeFile(rungFile, ids.join("\n")),
  };
}

async function takeOver(claimFile: string, clock: Clock, expires: Date): Promise<boolean> {
  if (await held(claimFile, clock)) {
    return false;
  }
  // Two listeners that both find a lapsed claim can both take it over, and the agent is
  // woken twice for the same mail. That's rare and harmless; a stricter claim isn't worth it.
  await rm(claimFile, { force: true });
  return create(claimFile, expires);
}

// Created only if it isn't there, so of two listeners starting at once, one gets the claim.
async function create(claimFile: string, expires: Date): Promise<boolean> {
  try {
    await writeFile(claimFile, expires.toISOString(), { flag: "wx" });
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") {
      return false;
    }
    throw error;
  }
}

// A claim that can't be read, or holds no time, is treated as lapsed: whatever left it is gone.
async function held(claimFile: string, clock: Clock): Promise<boolean> {
  return Date.parse(await readOrEmpty(claimFile)) > clock.now().getTime();
}

async function readOrEmpty(file: string): Promise<string> {
  return readFile(file, "utf8").catch(() => "");
}
