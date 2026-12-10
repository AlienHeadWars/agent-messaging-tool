import { describe, expect, it } from "vitest";
import * as library from "../src/index.js";

describe("git-store's entry point", () => {
  it("offers the git store and the real git runner", () => {
    expect(Object.keys(library).sort()).toEqual(["createGitStore", "makeGit"]);
  });
});
