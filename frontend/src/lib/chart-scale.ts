/** Round axis values from 0 to at least `max`, in about four steps. */
export function getTicks(max: number): number[] {
  if (max <= 0) return [0];
  const rough = max / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const factor = [1, 2, 2.5, 5].find((f) => f * magnitude >= rough) ?? 10;
  const step = factor * magnitude;
  const count = Math.ceil(max / step);
  // toPrecision removes floating point noise such as 0.30000000000000004.
  return Array.from({ length: count + 1 }, (_, i) => Number((i * step).toPrecision(12)));
}

/** Evenly spread positions for at most `maxLabels` labels, always with the first and the last. */
export function getLabelIndexes(count: number, maxLabels: number): number[] {
  const labels = Math.min(count, maxLabels);
  if (labels <= 1) return count > 0 ? [0] : [];
  return Array.from({ length: labels }, (_, i) => Math.round((i * (count - 1)) / (labels - 1)));
}
