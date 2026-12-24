/** ISSN utilities shared by client validation, AI post-processing and tests. */

export function normalizeIssn(input: string | null | undefined): string | null {
  if (!input) return null;
  const compact = input.toUpperCase().replace(/[^0-9X]/g, "");
  if (compact.length !== 8) return null;
  return `${compact.slice(0, 4)}-${compact.slice(4)}`;
}

/** ISO 3297 check digit (modulus 11). */
export function isValidIssn(input: string | null | undefined): boolean {
  const compact = (input ?? "").toUpperCase().replace(/[^0-9X]/g, "");
  if (!/^[0-9]{7}[0-9X]$/.test(compact)) return false;
  let total = 0;
  for (let i = 0; i < 7; i++) total += Number(compact[i]) * (8 - i);
  const expected = (11 - (total % 11)) % 11;
  const check = compact[7];
  return expected === 10 ? check === "X" : check === String(expected);
}

/** Keep the AI value when it cannot be normalised so the reviewer can see and fix it. */
export function cleanIssn(input: string | null | undefined): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (!trimmed || /^(-|–|—|n\/?a|tidak ada|null)$/i.test(trimmed)) return null;
  return normalizeIssn(trimmed) ?? trimmed.slice(0, 20);
}
