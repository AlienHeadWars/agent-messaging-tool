import { describe, expect, it } from "vitest";
import { dayBranch, parseDayBranch } from "../src/day-branch.js";

describe("dayBranch", () => {
  it("names the branch by the UTC day, then the receiver, then the sender", () => {
    expect(dayBranch(new Date("2026-12-10T09:30:00Z"), "bob", "ada")).toBe("day/2026-12-10/bob/ada");
  });

  it("uses the UTC day when the sender's local day is a different one", () => {
    expect(dayBranch(new Date("2026-12-10T23:30:00-05:00"), "bob", "ada")).toBe("day/2026-12-11/bob/ada");
  });
});

describe("parseDayBranch", () => {
  it("reads the day, receiver and sender back from a branch name", () => {
    expect(parseDayBranch("day/2026-12-10/bob/ada")).toEqual({ day: "2026-12-10", receiver: "bob", sender: "ada" });
  });

  it("ignores a branch that isn't a day branch", () => {
    expect(parseDayBranch("meta")).toBeUndefined();
    expect(parseDayBranch("day/2026-12-10/bob")).toBeUndefined();
    expect(parseDayBranch("day/yesterday/bob/ada")).toBeUndefined();
  });
});
