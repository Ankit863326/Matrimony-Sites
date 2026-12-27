export function normalizeIndianMobile(input: string): string | null {
  let digits = input.trim().replace(/[\s()-]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);

  if (/^0[6-9]\d{9}$/.test(digits)) digits = digits.slice(1);
  else if (/^91[6-9]\d{9}$/.test(digits)) digits = digits.slice(2);
  else if (!/^[6-9]\d{9}$/.test(digits)) return null;

  return `+91${digits}`;
}

export function parseIsoDateOnly(input: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input)) return null;
  const date = new Date(`${input}T00:00:00.000Z`);
  return Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== input ? null : date;
}
