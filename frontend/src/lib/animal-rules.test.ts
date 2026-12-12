import { expect, it } from "vitest";
import { getPastDateError, getQuantityError, productOf } from "./animal-rules";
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
