import { TAX_YEAR_2026, type FilingStatus } from "./taxYear2026.ts";

/** All money is in whole cents: $120,000 is 120_000_00. */
export interface VestTaxInput {
  filingStatus: FilingStatus;
  salaryCents: number;
  vestCents: number;
}

/** The part of the vest taxed at one rate. */
export interface BracketTax {
  ratePercent: number;
  amountCents: number;
  taxCents: number;
}

export interface VestTaxResult {
  taxableIncomeBeforeCents: number;
  taxableIncomeAfterCents: number;
  /** Only the brackets the vest touches, lowest rate first. */
  brackets: BracketTax[];
  federalTaxCents: number;
  withheldCents: number;
  /** Tax minus withholding. Negative means too much was withheld. */
  shortfallCents: number;
}

/**
 * Estimates the federal income tax on one RSU vest and compares it with the
 * flat-rate withholding. Assumes salary is the only other income.
 */
export function calculateVestTax(input: VestTaxInput): VestTaxResult {
  validate(input);
  const { filingStatus, salaryCents, vestCents } = input;
  const { standardDeductionCents, withholding } = TAX_YEAR_2026;

  // Taxable income can't go below zero, so any deduction the salary doesn't
  // use up reduces the taxable part of the vest.
  const deductionCents = standardDeductionCents[filingStatus];
  const taxableIncomeBeforeCents = Math.max(0, salaryCents - deductionCents);
  const taxableIncomeAfterCents = Math.max(0, salaryCents + vestCents - deductionCents);

  const brackets = splitByBracket(filingStatus, taxableIncomeBeforeCents, taxableIncomeAfterCents);
  const federalTaxCents = brackets.reduce((total, bracket) => total + bracket.taxCents, 0);
  const withheldCents = percentOf(vestCents, withholding.ratePercent);

  return {
    taxableIncomeBeforeCents,
    taxableIncomeAfterCents,
    brackets,
    federalTaxCents,
    withheldCents,
    shortfallCents: federalTaxCents - withheldCents,
  };
}

/** Splits the income between two points into the brackets it falls in. */
function splitByBracket(filingStatus: FilingStatus, fromCents: number, toCents: number): BracketTax[] {
  const result: BracketTax[] = [];
  const brackets = TAX_YEAR_2026.brackets[filingStatus];

  for (const [index, { ratePercent, startsAtCents }] of brackets.entries()) {
    // A bracket ends where the next one starts. The top bracket never ends.
    const endsAtCents = brackets[index + 1]?.startsAtCents ?? Infinity;
    const amountCents = Math.min(toCents, endsAtCents) - Math.max(fromCents, startsAtCents);

    if (amountCents > 0) {
      result.push({ ratePercent, amountCents, taxCents: percentOf(amountCents, ratePercent) });
    }
  }

  return result;
}

/** Multiplies whole numbers first, so the only rounding is to the nearest cent. */
function percentOf(amountCents: number, ratePercent: number): number {
  return Math.round((amountCents * ratePercent) / 100);
}

/** Types are gone at runtime, so check the values themselves. */
function validate({ filingStatus, salaryCents, vestCents }: VestTaxInput): void {
  if (!Object.hasOwn(TAX_YEAR_2026.brackets, filingStatus)) {
    throw new RangeError(`Unknown filing status: ${filingStatus}`);
  }
  requireWholeCents("salaryCents", salaryCents);
  requireWholeCents("vestCents", vestCents);

  if (vestCents > TAX_YEAR_2026.withholding.flatRateLimitCents) {
    throw new RangeError("Vests over $1,000,000 are not supported: a different withholding rule applies.");
  }
}

function requireWholeCents(name: string, value: number): void {
  // isSafeInteger also rejects NaN, Infinity and numbers too large to be exact.
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${name} must be a whole number of cents, zero or more. Got ${value}.`);
  }
}
