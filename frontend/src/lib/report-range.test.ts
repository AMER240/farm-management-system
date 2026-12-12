import { expect, it } from "vitest";
import { countDays } from "./dates";
import { getRangeError, lastDays } from "./report-range";

it("counts both ends, also across months and leap days", () => {
  expect(lastDays(30, "2026-12-06")).toEqual({ from: "2026-11-07", to: "2026-12-06" });
  expect(lastDays(1, "2026-12-06")).toEqual({ from: "2026-12-06", to: "2026-12-06" });
  expect(countDays("2028-02-28", "2028-03-01")).toBe(3);
});

it("accepts 366 days and refuses what the backend refuses", () => {
  expect(getRangeError(lastDays(366, "2026-12-06"))).toBeUndefined();
  expect(getRangeError(lastDays(367, "2026-12-06"))).toMatch("366");
  expect(getRangeError({ from: "2026-12-02", to: "2026-12-01" })).toMatch("sonra olamaz");
  expect(getRangeError({ from: "", to: "2026-12-01" })).toMatch("seçin");
});
