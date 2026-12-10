import { describe, expect, it } from "vitest";
import * as library from "../src/index.js";

describe("the library's entry point", () => {
  it("offers sending, reading and the real git runner", () => {
    expect(Object.keys(library).sort()).toEqual(["makeGit", "readMessages", "sendMessage"]);
  });
});
