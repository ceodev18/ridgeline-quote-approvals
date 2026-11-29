/** Calendar date (YYYY-MM-DD) for policy evaluation in Central time. */
export function policyDateFromIso(policyNowIso: string): string {
  const match = policyNowIso.match(/^(\d{4}-\d{2}-\d{2})/);
  if (!match?.[1]) {
    throw new Error(`invalid policy instant: ${policyNowIso}`);
  }
  return match[1];
}

export function parseInstantMs(iso: string): number {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) {
    throw new Error(`invalid ISO timestamp: ${iso}`);
  }
  return ms;
}

export function hoursBetweenEarlierAndLater(earlierIso: string, laterIso: string): number {
  const earlier = parseInstantMs(earlierIso);
  const later = parseInstantMs(laterIso);
  return (later - earlier) / (1000 * 60 * 60);
}

export function isContractValidOnDate(
  validFrom: string,
  validTo: string,
  asOfDate: string
): boolean {
  return validFrom <= asOfDate && asOfDate <= validTo;
}