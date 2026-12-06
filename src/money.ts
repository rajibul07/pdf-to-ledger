/** Parse "1,234.56", "-1,234.56", "(1,234.56)", "1,234.56 CR/DR" into a number. */
export function parseMoney(raw: string): number | null {
  let s = raw.trim();
  if (!s) return null;
  let sign = 1;
  if (/^\(.*\)$/.test(s)) {
    sign = -1;
    s = s.slice(1, -1);
  }
  if (/\bDR$/i.test(s)) {
    sign = -1;
    s = s.replace(/\s*DR$/i, '');
  }
  s = s.replace(/\s*CR$/i, '');
  if (s.startsWith('-')) {
    sign *= -1;
    s = s.slice(1);
  }
  s = s.replace(/[$£€₹,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  return sign * Number(s);
}

/** Work in integer cents to avoid floating-point drift. */
export const toCents = (n: number) => Math.round(n * 100);
export const fromCents = (c: number) => c / 100;

/** Convert MM/DD/YYYY or DD/MM/YYYY to ISO. dayFirst decides ambiguous dates. */
export function toIsoDate(raw: string, dayFirst = false): string | null {
  const m = raw.trim().match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);
  if (!m) return null;
  let [a, b, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 100) y += 2000;
  let month = dayFirst ? b : a;
  let day = dayFirst ? a : b;
  if (month > 12 && day <= 12) [month, day] = [day, month];
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
