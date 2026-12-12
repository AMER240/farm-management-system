import { describe, expect, it } from "vitest";
import {
  allowedPlantingStatusOptions,
  FIELD_AREA_MAX_INTEGER_DIGITS,
  FIELD_AREA_MAX_SCALE,
  HARVEST_QTY_MAX_INTEGER_DIGITS,
  HARVEST_QTY_MAX_SCALE,
  validateExpectedHarvestDate,
  validateGrowthDays,
  validateHarvestDate,
  validatePositiveDecimal,
} from "./crop-rules";

describe("validatePositiveDecimal", () => {
  const areaOpts = {
    maxScale: FIELD_AREA_MAX_SCALE,
    maxIntegerDigits: FIELD_AREA_MAX_INTEGER_DIGITS,
    example: "12,5",
  };
  const harvestOpts = {
    maxScale: HARVEST_QTY_MAX_SCALE,
    maxIntegerDigits: HARVEST_QTY_MAX_INTEGER_DIGITS,
    example: "1250,5",
  };

  it("parses valid positive Turkish and dot decimal strings", () => {
    expect(validatePositiveDecimal("12,5", areaOpts)).toEqual({ value: "12.5" });
    expect(validatePositiveDecimal("1.250,25", areaOpts)).toEqual({ value: "1250.25" });
    expect(validatePositiveDecimal("0,125", harvestOpts)).toEqual({ value: "0.125" });
  });

  it("rejects zero, negatives, non-numbers and excess precision", () => {
    expect(validatePositiveDecimal("0", areaOpts).error).toBeDefined();
    expect(validatePositiveDecimal("0,00", areaOpts).error).toBeDefined();
    expect(validatePositiveDecimal("-5", areaOpts).error).toBeDefined();
    expect(validatePositiveDecimal("abc", areaOpts).error).toBeDefined();
    expect(validatePositiveDecimal("12,345", areaOpts).error).toContain("2 ondalık");
    expect(validatePositiveDecimal("12,3456", harvestOpts).error).toContain("3 ondalık");
    expect(validatePositiveDecimal("123456789", areaOpts).error).toContain("8 basamak");
  });
});

describe("validateGrowthDays", () => {
  it("accepts integers from 1 to 3650", () => {
    expect(validateGrowthDays("1")).toEqual({ value: 1 });
    expect(validateGrowthDays("120")).toEqual({ value: 120 });
    expect(validateGrowthDays("3650")).toEqual({ value: 3650 });
  });

  it("rejects zero, negative, fractional, or oversized values", () => {
    expect(validateGrowthDays("0").error).toBeDefined();
    expect(validateGrowthDays("-10").error).toBeDefined();
    expect(validateGrowthDays("12.5").error).toBeDefined();
    expect(validateGrowthDays("3651").error).toBeDefined();
    expect(validateGrowthDays("").error).toBeDefined();
  });
});

describe("date rules", () => {
  it("checks expectedHarvestDate against plantingDate", () => {
    expect(validateExpectedHarvestDate("2026-05-01", "")).toBeUndefined();
    expect(validateExpectedHarvestDate("2026-05-01", "2026-05-01")).toBeUndefined();
    expect(validateExpectedHarvestDate("2026-05-01", "2026-08-01")).toBeUndefined();
    expect(validateExpectedHarvestDate("2026-05-01", "2026-04-30")).toBe(
      "Beklenen hasat tarihi ekim tarihinden önce olamaz.",
    );
  });

  it("checks harvestDate against plantingDate and todayUtc", () => {
    expect(validateHarvestDate("2026-06-10", "2026-05-01", "2026-06-15")).toBeUndefined();
    expect(validateHarvestDate("2026-04-30", "2026-05-01", "2026-06-15")).toBe(
      "Hasat tarihi ekim tarihinden önce olamaz.",
    );
    expect(validateHarvestDate("2026-06-16", "2026-05-01", "2026-06-15")).toBe(
      "Hasat tarihi bugünden sonra olamaz.",
    );
  });
});

describe("allowedPlantingStatusOptions", () => {
  it("matches backend manual transitions", () => {
    expect(allowedPlantingStatusOptions("PLANTED")).toEqual(["PLANTED", "GROWING", "CANCELLED"]);
    expect(allowedPlantingStatusOptions("GROWING")).toEqual(["GROWING", "CANCELLED"]);
    expect(allowedPlantingStatusOptions("HARVESTED")).toEqual(["HARVESTED"]);
    expect(allowedPlantingStatusOptions("CANCELLED")).toEqual(["CANCELLED"]);
  });
});
