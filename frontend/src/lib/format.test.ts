import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime, formatDecimal, parseDecimalInput } from "./format";

describe("formatDecimal", () => {
  it.each([
    ["0", "0"],
    ["999", "999"],
    ["1250.5", "1.250,5"],
    ["1234567", "1.234.567"],
    ["12345678901.123", "12.345.678.901,123"],
  ])("%s → %s", (value, expected) => expect(formatDecimal(value)).toBe(expected));
});

describe("parseDecimalInput", () => {
  it.each([
    ["12,5", "12.5"],
    ["12.5", "12.5"],
    [" 7 ", "7"],
    ["0,125", "0.125"],
    ["0.125", "0.125"],
    ["1.250", "1250"],
    ["1.250,5", "1250.5"],
  ])("%s → %s", (input, expected) => expect(parseDecimalInput(input)).toBe(expected));

  it.each(["", "abc", "-5", "1,2,3", "12.", ",5", "1.25.000", "1e3"])("rejects %j", (input) =>
    expect(parseDecimalInput(input)).toBeNull(),
  );

  it("reads back what formatDecimal prints", () => {
    for (const value of ["0.5", "1250", "1250.5", "1234567.001"]) {
      expect(parseDecimalInput(formatDecimal(value))).toBe(value);
    }
  });
});

describe("dates", () => {
  it("formats a calendar day", () => expect(formatDate("2026-03-05")).toBe("05.03.2026"));
  it("formats timestamps in Turkish time", () =>
    expect(formatDateTime("2026-12-04T22:30:00.000Z")).toBe("05.12.2026 01:30"));
});
