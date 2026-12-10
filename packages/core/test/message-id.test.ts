import { describe, expect, it } from "vitest";
import { makeMessageId, messageDay } from "../src/message-id.js";

const sentAt = new Date("2026-12-08T18:15:00.250Z");

describe("makeMessageId", () => {
  it("names a message by its UTC send time to the second, its sender and its subject", () => {
    expect(makeMessageId(sentAt, "ada", "Level swap step 1 reviewed")).toBe("20261208T181500Z-ada-level-swap-step-1-reviewed");
  });

  it("uses the UTC date, not the local one, near midnight", () => {
    expect(makeMessageId(new Date("2026-12-31T23:59:59Z"), "bob", "Year end")).toBe("20261231T235959Z-bob-year-end");
  });

  it("keeps only letters and digits from the subject, joined by single hyphens", () => {
    expect(makeMessageId(sentAt, "ada", "  Re: the build -- it's RED!  ")).toBe("20261208T181500Z-ada-re-the-build-it-s-red");
  });

  it("cuts a long subject to 40 characters, without a trailing hyphen", () => {
    const subject = "one two three four five six seven eight nine ten";
    const id = makeMessageId(sentAt, "ada", subject);
    expect(id).toBe("20261208T181500Z-ada-one-two-three-four-five-six-seven-eight");
  });

  it("calls a subject with no letters or digits a message", () => {
    expect(makeMessageId(sentAt, "cleo", "!!!")).toBe("20261208T181500Z-cleo-message");
  });
});

describe("messageDay", () => {
  it("reads the UTC day a message was sent on from its ID", () => {
    expect(messageDay("20261208T181500Z-ada-level-swap")).toBe("2026-12-08");
  });

  it("gives the UTC day, which a sender west of Greenwich may still call the day before", () => {
    const id = makeMessageId(new Date("2026-12-10T23:30:00-05:00"), "ada", "Late");
    expect(messageDay(id)).toBe("2026-12-11");
  });
});
