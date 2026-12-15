import { describe, expect, it } from "vitest";
import { checkStoreUrl } from "../src/check-store-url.js";

const refusal = "The store's URL holds a credential. Keep the store's credentials in git's credential helper, not in its URL.";

describe("a store's URL", () => {
  it("is refused when it carries a credential over HTTP or HTTPS, which would land in settings and transcripts", () => {
    expect(() => {
      checkStoreUrl("https://ada-token@git.example.invalid/team/store.git");
    }).toThrow(refusal);
    expect(() => {
      checkStoreUrl("http://ada:hunter2@git.example.invalid/team/store.git");
    }).toThrow(refusal);
  });

  it("is accepted with no credential, over SSH with its user name, or as a path", () => {
    for (const store of ["https://git.example.invalid/team/store.git", "ssh://git@git.example.invalid/team/store.git", "git@git.example.invalid:team/store.git", "/home/ada/store.git", "C:\\Users\\ada\\store.git"]) {
      expect(() => {
        checkStoreUrl(store);
      }).not.toThrow();
    }
  });
});
