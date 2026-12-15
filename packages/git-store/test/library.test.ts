import { describe, expect, it } from "vitest";
import * as library from "../src/index.js";

describe("git-store's entry point", () => {
  it("offers the git store, the real git runner and each agent's own copy's folder", () => {
    expect(Object.keys(library).sort()).toEqual(["agentCopy", "createGitStore", "makeGit"]);
  });
});
