import { describe, expect, it } from "vitest";
import {
  addDaysUtc,
  addDecimalStrings,
  compareDecimalStrings,
  formatDate,
  formatDateTime,
  formatDecimal,
  normalizeDecimalString,
  parseDecimalInput,
  subtractDecimalStrings,
} from "./format";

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
  it("adds days in UTC without timezone drift", () => {
    expect(addDaysUtc("2026-03-15", 120)).toBe("2026-07-13");
    expect(addDaysUtc("2026-10-20", 240)).toBe("2027-06-17");
  });
});

describe("exact decimal string helpers", () => {
  it("sums decimal strings without floating-point errors", () => {
    expect(addDecimalStrings("0.1", "0.2", 3)).toBe("0.3");
    expect(addDecimalStrings("12000", "6250.5", 3)).toBe("18250.5");
    expect(addDecimalStrings("999999999.125", "0.875", 3)).toBe("1000000000");
  });

  it("normalizes redundant zeroes", () => {
    expect(normalizeDecimalString("0012.500")).toBe("12.5");
    expect(normalizeDecimalString("12.00")).toBe("12");
    expect(normalizeDecimalString("0.050")).toBe("0.05");
  });

  it("subtracts and compares decimal strings without Number", () => {
    expect(subtractDecimalStrings("10", "3.25", 3)).toBe("6.75");
    expect(subtractDecimalStrings("0.3", "0.1", 3)).toBe("0.2");
    expect(subtractDecimalStrings("5", "5.001", 3)).toBeNull();
    expect(compareDecimalStrings("85", "500", 3)).toBe(-1);
    expect(compareDecimalStrings("10.5", "10.500", 3)).toBe(0);
    expect(compareDecimalStrings("100.001", "100", 3)).toBe(1);
  });
});
