export type FilingStatus = "single" | "marriedFilingJointly";

export interface Bracket {
  readonly ratePercent: number;
  /** Taxable income where this rate starts. It ends where the next one starts. */
  readonly startsAtCents: number;
}

export interface TaxYearFigures {
  readonly taxYear: number;
  readonly standardDeductionCents: Readonly<Record<FilingStatus, number>>;
  /** Lowest rate first. The calculator relies on this order. */
  readonly brackets: Readonly<Record<FilingStatus, readonly Bracket[]>>;
  /** Source for the standard deduction and brackets. */
  readonly incomeTaxSourceUrl: string;
  readonly withholding: {
    readonly ratePercent: number;
    /**
     * The IRS limit covers all supplemental pay (bonuses, vests) from one
     * employer in a calendar year. We only see one vest, so we can't detect
     * earlier payments that count toward it.
     */
    readonly flatRateLimitCents: number;
    /** See section 7, "Supplemental Wages". */
    readonly sourceUrl: string;
  };
}

// Amounts are in cents. The last underscore marks the decimal point,
// so 16_100_00 is $16,100.00.
export const TAX_YEAR_2026: TaxYearFigures = {
  taxYear: 2026,
  standardDeductionCents: {
    single: 16_100_00,
    marriedFilingJointly: 32_200_00,
  },
  brackets: {
    single: [
      { ratePercent: 10, startsAtCents: 0 },
      { ratePercent: 12, startsAtCents: 12_400_00 },
      { ratePercent: 22, startsAtCents: 50_400_00 },
      { ratePercent: 24, startsAtCents: 105_700_00 },
      { ratePercent: 32, startsAtCents: 201_775_00 },
      { ratePercent: 35, startsAtCents: 256_225_00 },
      { ratePercent: 37, startsAtCents: 640_600_00 },
    ],
    marriedFilingJointly: [
      { ratePercent: 10, startsAtCents: 0 },
      { ratePercent: 12, startsAtCents: 24_800_00 },
      { ratePercent: 22, startsAtCents: 100_800_00 },
      { ratePercent: 24, startsAtCents: 211_400_00 },
      { ratePercent: 32, startsAtCents: 403_550_00 },
      { ratePercent: 35, startsAtCents: 512_450_00 },
      { ratePercent: 37, startsAtCents: 768_700_00 },
    ],
  },
  incomeTaxSourceUrl:
    "https://www.irs.gov/newsroom/irs-releases-tax-inflation-adjustments-for-tax-year-2026-including-amendments-from-the-one-big-beautiful-bill",
  withholding: {
    ratePercent: 22,
    flatRateLimitCents: 1_000_000_00,
    sourceUrl: "https://www.irs.gov/pub/irs-prior/p15--2026.pdf",
  },
};
