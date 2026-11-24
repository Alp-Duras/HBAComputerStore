/** Display label for a facet value: numeric values gain their unit ("2" → "2 modules"). */
export function facetValueLabel(value: string, unit: string | null): string {
  return unit && /^\d+(\.\d+)?$/.test(value) ? `${value} ${unit}` : value;
}

/** Formats a range bound without trailing noise ("4.70" → "4.7"). */
export function formatBound(value: number): string {
  return Number.isInteger(value) ? value.toLocaleString('en-CA') : String(Number(value.toFixed(3)));
}

/**
 * Up to four "X or more" quick thresholds strictly inside (min, max), from the 1–2–5 series
 * (DESIGN.md §7.2: quick chips instead of a slider because of outliers, DQ-19).
 */
export function quickThresholds(min: number | null, max: number | null, count = 4): number[] {
  if (min === null || max === null || max <= min) return [];
  const series: number[] = [];
  for (let exp = -2; exp <= 7; exp++) {
    for (const base of [1, 2, 5]) {
      const v = Number((base * 10 ** exp).toPrecision(3));
      if (v > min && v < max) series.push(v);
    }
  }
  if (series.length <= count) return series;
  const step = (series.length - 1) / (count - 1);
  return [...new Set(Array.from({ length: count }, (_, i) => series[Math.round(i * step)]!))];
}
