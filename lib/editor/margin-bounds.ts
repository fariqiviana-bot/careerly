export const MIN_MARGIN_MM = 10;
export const MAX_MARGIN_MM = 25;
export const STEP_MARGIN_MM = 1;
export const DEFAULT_MARGIN_MM = 12;
export const MM_PER_INCH = 25.4;

export function clampMarginMm(mm: number): number {
  if (typeof mm !== "number" || !Number.isFinite(mm)) {
    return DEFAULT_MARGIN_MM;
  }
  return Math.min(MAX_MARGIN_MM, Math.max(MIN_MARGIN_MM, Math.round(mm)));
}

export function mmToInches(mm: number): number {
  return Number((clampMarginMm(mm) / MM_PER_INCH).toFixed(4));
}

export function inchesToMm(inches: number | undefined): number {
  if (typeof inches !== "number" || !Number.isFinite(inches)) {
    return DEFAULT_MARGIN_MM;
  }
  return clampMarginMm(inches * MM_PER_INCH);
}

export function clampMarginInches(inches: number | undefined): number {
  return mmToInches(inchesToMm(inches));
}