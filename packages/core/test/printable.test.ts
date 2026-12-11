import { describe, expect, it } from "vitest";
import { printable } from "../src/printable.js";

describe("printable", () => {
  it("escapes control characters, so another agent's text can't move the cursor, clear the screen or retitle the terminal", () => {
    expect(printable("Hi\u001b[2J\u001b]0;owned\u0007")).toBe("Hi\\u001b[2J\\u001b]0;owned\\u0007");
    expect(printable("over\rwrite")).toBe("over\\u000dwrite");
    expect(printable("del\u007f and csi\u009b")).toBe("del\\u007f and csi\\u009b");
  });

  it("escapes the bidi controls, so text can't be made to read differently from what it is", () => {
    expect(printable("report\u202etxt.exe")).toBe("report\\u202etxt.exe");
    expect(printable("\u202a\u202b\u202c\u202d\u2066\u2067\u2068\u2069")).toBe("\\u202a\\u202b\\u202c\\u202d\\u2066\\u2067\\u2068\\u2069");
  });

  it("leaves the zero-width joiner alone, since emoji are built with it", () => {
    expect(printable("👩\u200d💻")).toBe("👩\u200d💻");
  });

  it("keeps lines and tabs, and turns a Windows line ending into a plain one", () => {
    expect(printable("one\ttwo\nthree\r\nfour\n")).toBe("one\ttwo\nthree\nfour\n");
  });

  it("leaves ordinary text alone, accents and emoji included", () => {
    expect(printable("Café ☕ — déjà vu 🎯")).toBe("Café ☕ — déjà vu 🎯");
  });
});
