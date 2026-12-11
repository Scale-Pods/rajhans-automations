const inr = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

export const num = (n: number) => inr.format(Math.round(n));
export const rupees = (n: number) => `₹${inr.format(Math.round(n))}`;
export const kg = (n: number) => `${inr.format(Math.round(n))} kg`;

export function compactRupees(n: number): string {
  const a = Math.abs(n);
  if (a >= 1e7) return `₹${trim(n / 1e7)} Cr`;
  if (a >= 1e5) return `₹${trim(n / 1e5)} L`;
  return rupees(n);
}

export function tonnes(n: number): string {
  return n >= 1000 ? `${trim(n / 1000)} t` : kg(n);
}

// Drops zeros after the decimal point only: 50 stays 50, 2.50 becomes 2.5.
function trim(v: number): string {
  return String(Number(v.toFixed(v >= 100 ? 0 : v >= 10 ? 1 : 2)));
}

export const pct = (n: number) => `${Math.round(n)}%`;

export const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
