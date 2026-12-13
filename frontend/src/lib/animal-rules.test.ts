import { expect, it } from "vitest";
import {
  allowedStatusChanges,
  getLengthError,
  getPastDateError,
  getQuantityError,
  getRecordDateError,
  isArchivedStatus,
  productOf,
} from "./animal-rules";
import { addDays } from "./dates";
import { todayUtc } from "./format";

it("gives each species its product", () => {
  expect(productOf.GOAT).toEqual({ productType: "MILK", unit: "LITER" });
  expect(productOf.CHICKEN).toEqual({ productType: "EGGS", unit: "PIECE" });
});

it("accepts today but no future or missing date", () => {
  expect(getPastDateError(todayUtc())).toBeUndefined();
  expect(getPastDateError(addDays(todayUtc(), 1))).toMatch("bugünden sonra");
  expect(getPastDateError("")).toMatch("seçin");
});

it.each(["0", "0,0", "0,000", "-3", "", "abc"])("refuses %j as an amount", (input) => {
  expect(getQuantityError(input, "LITER")).toMatch("Sıfırdan büyük");
});

it("allows fractions for litres only", () => {
  expect(getQuantityError("12,5", "LITER")).toBeUndefined();
  expect(getQuantityError("0,5", "LITER")).toBeUndefined();
  expect(getQuantityError("12", "PIECE")).toBeUndefined();
  expect(getQuantityError("12,5", "PIECE")).toMatch("tam sayı");
});

it("limits litres to 3 decimals, as the backend stores them", () => {
  expect(getQuantityError("12,125", "LITER")).toBeUndefined();
  expect(getQuantityError("12,1255", "LITER")).toMatch("3 ondalık");
  expect(getQuantityError("1234567890", "LITER")).toMatch("çok büyük");
});

it("refuses a record date before the birth date", () => {
  expect(getRecordDateError("2024-01-01", "2024-01-01")).toBeUndefined();
  expect(getRecordDateError("2023-12-31", "2024-01-01")).toMatch("doğum tarihinden önce");
  expect(getRecordDateError(addDays(todayUtc(), 1), "2024-01-01")).toMatch("bugünden sonra");
});

it("follows the backend status flow", () => {
  expect(allowedStatusChanges("ACTIVE")).toEqual(["SICK", "SOLD", "DECEASED"]);
  expect(allowedStatusChanges("SICK")).toEqual(["ACTIVE", "SOLD", "DECEASED"]);
  expect(allowedStatusChanges("SOLD")).toEqual([]);
  expect(isArchivedStatus("DECEASED")).toBe(true);
  expect(isArchivedStatus("SICK")).toBe(false);
});

it("counts trimmed characters against the limit", () => {
  expect(getLengthError(" abc ", 3)).toBeUndefined();
  expect(getLengthError("abcd", 3)).toMatch("En fazla 3");
});
