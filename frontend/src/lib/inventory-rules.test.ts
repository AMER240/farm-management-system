import { describe, expect, it } from "vitest";
import {
  formatInsufficientStockMessage,
  isInsufficientStock,
  isLowStock,
  isWholeDecimal,
  validateMinQuantity,
  validateMovementQuantity,
} from "./inventory-rules";

describe("inventory rules", () => {
  it("checks whole numbers accurately", () => {
    expect(isWholeDecimal("10")).toBe(true);
    expect(isWholeDecimal("10.000")).toBe(true);
    expect(isWholeDecimal("10.5")).toBe(false);
    expect(isWholeDecimal("0.001")).toBe(false);
  });

  it("evaluates low stock and insufficient stock using exact decimals", () => {
    expect(isLowStock("85", "500")).toBe(true);
    expect(isLowStock("500", "500")).toBe(true);
    expect(isLowStock("500.001", "500")).toBe(false);

    expect(isInsufficientStock("OUT", "85.001", "85")).toBe(true);
    expect(isInsufficientStock("OUT", "85", "85")).toBe(false);
    expect(isInsufficientStock("IN", "1000", "0")).toBe(false);
    expect(formatInsufficientStockMessage("15", "10", "KG")).toContain("Yetersiz stok");
  });

  it("validates minQuantity (allows 0/blank, enforces whole number for PIECE)", () => {
    expect(validateMinQuantity("", "KG")).toEqual({ value: "0" });
    expect(validateMinQuantity("0", "PIECE")).toEqual({ value: "0" });
    expect(validateMinQuantity("12,5", "KG")).toEqual({ value: "12.5" });
    expect(validateMinQuantity("10", "PIECE")).toEqual({ value: "10" });
    expect(validateMinQuantity("10,5", "PIECE").error).toContain("tam sayı");
    expect(validateMinQuantity("-5", "KG").error).toBeDefined();
    expect(validateMinQuantity("1,2345", "LITER").error).toContain("3 ondalık");
  });

  it("validates movement quantity (must be > 0, whole number for PIECE)", () => {
    expect(validateMovementQuantity("25,5", "KG")).toEqual({ value: "25.5" });
    expect(validateMovementQuantity("3", "PIECE")).toEqual({ value: "3" });
    expect(validateMovementQuantity("0", "KG").error).toContain("sıfırdan büyük");
    expect(validateMovementQuantity("-4", "KG").error).toBeDefined();
    expect(validateMovementQuantity("2,5", "PIECE").error).toContain("tam sayı");
    expect(validateMovementQuantity("1,2345", "KG").error).toContain("3 ondalık");
  });
});
