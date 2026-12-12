import { expect, it } from "vitest";
import { getLabelIndexes, getTicks } from "./chart-scale";

it.each([
  [0, [0]],
  [4, [0, 1, 2, 3, 4]],
  [10, [0, 2.5, 5, 7.5, 10]],
  [10.5, [0, 5, 10, 15]],
  [499.5, [0, 200, 400, 600]],
  [12000, [0, 5000, 10000, 15000]],
])("covers a maximum of %d with round ticks", (max, ticks) => expect(getTicks(max)).toEqual(ticks));

it("labels the first and last day without repeating one", () => {
  expect(getLabelIndexes(30, 4)).toEqual([0, 10, 19, 29]);
  expect(getLabelIndexes(2, 4)).toEqual([0, 1]);
  expect(getLabelIndexes(1, 4)).toEqual([0]);
});
