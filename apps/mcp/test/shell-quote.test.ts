import { describe, expect, it } from "vitest";
import { shellQuote } from "../src/shell-quote.js";

describe("a word quoted for the agent's shell", () => {
  it("is read whole and as written, spaces, dollars, backticks and single quotes included", () => {
    expect(shellQuote("C:\\Users\\Ada O'Brien\\$HOME`x`")).toBe("'C:\\Users\\Ada O'\\''Brien\\$HOME`x`'");
  });
});
