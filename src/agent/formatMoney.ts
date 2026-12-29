const dollarFormat = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/** Turns whole cents into text: 754000 becomes "$7,540.00". */
export function formatMoney(cents: number): string {
  return dollarFormat.format(cents / 100);
}
