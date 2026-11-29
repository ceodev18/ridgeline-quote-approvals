export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export function roundRatio(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}