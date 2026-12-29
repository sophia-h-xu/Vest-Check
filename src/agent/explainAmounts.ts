// Explains where each dollar amount came from. The AI isn't involved: this code
// writes the text from the tool results and the published IRS figures.
import { TAX_YEAR_2026 } from "../calculator/taxYear2026.ts";
import type { Household } from "../db/getHousehold.ts";
import type { Explanation } from "../shared/explanation.ts";
import { formatMoney } from "./formatMoney.ts";
import type { HouseholdResult, ShortfallResult } from "./tools.ts";

const { incomeTaxSourceUrl, standardDeductionCents, taxYear, withholding } = TAX_YEAR_2026;

const HOUSEHOLD_RECORD = { title: "Your household record (made-up data)" };
const IRS_BRACKETS = {
  title: `IRS: ${taxYear} tax brackets and standard deduction`,
  url: incomeTaxSourceUrl,
};
const IRS_WITHHOLDING = {
  title: `IRS Publication 15 (${taxYear}), section 7`,
  url: withholding.sourceUrl,
};

const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });

/** Explains every dollar amount in the tool results. */
export function explainAmounts(household: Household, toolResults: unknown[]): Explanation[] {
  const all = toolResults.flatMap((result) => {
    if (isShortfallResult(result)) return explainShortfall(household, result);
    if (isHouseholdResult(result)) return explainHousehold(household);
    return []; // The tool returned an error, so there are no amounts.
  });

  // The same amount can appear in both tools. Keep one copy of each explanation.
  return [...new Map(all.map((item) => [`${item.label} ${item.amount}`, item])).values()];
}

function explainHousehold({ salaryCents, vests }: Household): Explanation[] {
  return [
    lookedUp("Your yearly salary", formatMoney(salaryCents)),
    ...vests.map((vest) => lookedUp(vestLabel(vest.vestDate), formatMoney(vest.valueCents))),
  ];
}

function explainShortfall(household: Household, result: ShortfallResult): Explanation[] {
  const deductionCents = standardDeductionCents[household.filingStatus];
  const salary = formatMoney(household.salaryCents);
  const deduction = formatMoney(deductionCents);
  const { taxableIncomeBeforeVest: before, taxableIncomeAfterVest: after } = result;
  const { vestValue, federalTaxOnVest: tax, withheldAt22Percent: withheld, difference } = result;

  const salaryInput = { label: "Your yearly salary", value: salary };
  const vestInput = { label: "Value of the vest", value: vestValue };
  const deductionInput = { label: "Standard deduction", value: deduction };
  const taxInput = { label: "Federal income tax on the vest", value: tax };
  const withheldInput = { label: "Withheld by your employer", value: withheld };

  const tooMuchWithheld = result.outcome === "too much was withheld";

  return [
    explainVestValue(household, result),
    {
      amount: before,
      label: "Taxable income before the vest",
      inputs: [salaryInput, deductionInput],
      formula: household.salaryCents < deductionCents
        ? belowZero(`${salary} − ${deduction}`)
        : `${salary} − ${deduction} = ${before}`,
      sources: [HOUSEHOLD_RECORD, IRS_BRACKETS],
    },
    {
      amount: after,
      label: "Taxable income including the vest",
      inputs: [salaryInput, vestInput, deductionInput],
      formula: result.brackets.length === 0
        ? belowZero(`${salary} + ${vestValue} − ${deduction}`)
        : `${salary} + ${vestValue} − ${deduction} = ${after}`,
      sources: [HOUSEHOLD_RECORD, IRS_BRACKETS],
    },
    ...explainBrackets(household, result),
    {
      amount: withheld,
      label: "Withheld by your employer",
      inputs: [vestInput, { label: "Flat withholding rate", value: `${withholding.ratePercent}%` }],
      formula: `${vestValue} × ${withholding.ratePercent}% = ${withheld}`,
      sources: [IRS_WITHHOLDING],
    },
    {
      amount: difference,
      label: `${tooMuchWithheld ? "Too much withheld" : "Extra tax"} on your ${formatDate(result.vestDate)} vest`,
      inputs: [taxInput, withheldInput],
      formula: tooMuchWithheld
        ? `${withheld} − ${tax} = ${difference}`
        : `${tax} − ${withheld} = ${difference}`,
      sources: [IRS_BRACKETS, IRS_WITHHOLDING],
    },
  ];
}

function explainVestValue(household: Household, { vestDate, vestValue }: ShortfallResult): Explanation {
  const parts = household.vests
    .filter((vest) => vest.vestDate === vestDate)
    .map((vest) => formatMoney(vest.valueCents));
  const explanation = lookedUp(vestLabel(vestDate), vestValue);
  if (parts.length < 2) return explanation;

  return {
    ...explanation,
    label: `Total of your ${formatDate(vestDate)} vests`,
    inputs: parts.map((value, index) => ({ label: `Vest ${index + 1}`, value })),
    formula: `${parts.join(" + ")} = ${vestValue}`,
  };
}

/** Explains how much of the vest falls in each bracket, and the tax on each part. */
function explainBrackets(household: Household, result: ShortfallResult): Explanation[] {
  const { brackets, federalTaxOnVest: tax } = result;
  const last = brackets.length - 1;

  const parts = brackets.map(({ rate, amountTaxed }, index): Explanation => {
    // The vest starts where the salary stops, then fills one bracket after another.
    const from = index === 0 ? result.taxableIncomeBeforeVest : bracketStart(household, rate);
    const next = brackets[index + 1];
    const to = next ? bracketStart(household, next.rate) : result.taxableIncomeAfterVest;
    return {
      amount: amountTaxed,
      label: `Part of the vest taxed at ${rate}`,
      inputs: [
        { label: index === 0 ? "Taxable income before the vest" : `${rate} bracket starts at`, value: from },
        { label: index === last ? "Taxable income including the vest" : `${rate} bracket ends at`, value: to },
      ],
      formula: `${to} − ${from} = ${amountTaxed}`,
      sources: [IRS_BRACKETS],
    };
  });

  const taxes = brackets.map(
    (bracket): Explanation => ({
      amount: bracket.tax,
      label: `Tax on the part taxed at ${bracket.rate}`,
      inputs: [
        { label: `Part of the vest taxed at ${bracket.rate}`, value: bracket.amountTaxed },
        { label: "Tax rate", value: bracket.rate },
      ],
      formula: `${bracket.amountTaxed} × ${bracket.rate} = ${bracket.tax}`,
      sources: [IRS_BRACKETS],
    }),
  );

  const label = "Federal income tax on the vest";
  // With one bracket, its tax is the whole tax, so explain it once.
  const [only] = taxes;
  if (only && taxes.length === 1) return [...parts, { ...only, label }];

  const total: Explanation = {
    amount: tax,
    label,
    inputs: taxes.map(({ label, amount }) => ({ label, value: amount })),
    formula:
      taxes.length === 0
        ? `None of the vest is taxable, so the tax is ${tax}`
        : `${taxes.map(({ amount }) => amount).join(" + ")} = ${tax}`,
    sources: [IRS_BRACKETS],
  };
  return [...parts, ...taxes, total];
}

/** The taxable income where a rate starts, such as "$403,550.00" for "32%". */
function bracketStart({ filingStatus }: Household, rate: string): string {
  const bracket = TAX_YEAR_2026.brackets[filingStatus].find((item) => `${item.ratePercent}%` === rate);
  if (!bracket) throw new Error(`There is no ${rate} bracket.`);
  return formatMoney(bracket.startsAtCents);
}

/** Taxable income can't be negative, so anything below zero counts as zero. */
function belowZero(calculation: string): string {
  return `${calculation} is below zero, so it counts as ${formatMoney(0)}`;
}

function lookedUp(label: string, amount: string): Explanation {
  return { amount, label, inputs: [], formula: null, sources: [HOUSEHOLD_RECORD] };
}

function vestLabel(vestDate: string): string {
  return `Value of your ${formatDate(vestDate)} vest`;
}

/** Turns "2026-03-15" into "March 15, 2026". */
function formatDate(isoDate: string): string {
  return dateFormat.format(new Date(isoDate));
}

// Tool results arrive as "unknown". These check which one it is, and tell
// TypeScript the answer, like isinstance in Python.
function isShortfallResult(result: unknown): result is ShortfallResult {
  return typeof result === "object" && result !== null && "federalTaxOnVest" in result;
}

function isHouseholdResult(result: unknown): result is HouseholdResult {
  return typeof result === "object" && result !== null && "salary" in result;
}
