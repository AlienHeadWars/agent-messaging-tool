import { describe, expect, it } from "vitest";
import { dayBranch, parseDayBranch } from "../src/day-branch.js";

describe("dayBranch", () => {
  it("names the branch by the day, then the receiver, then the sender", () => {
    expect(dayBranch("2026-12-10", "bob", "ada")).toBe("day/2026-12-10/bob/ada");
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
