import { describe, expect, it } from "vitest";
import { calculateVestTax, type VestTaxInput } from "../src/calculator/calculateVestTax.ts";
import type { FilingStatus } from "../src/calculator/taxYear2026.ts";

/** Lets tests read in dollars while the calculator works in cents. */
const dollars = (amount: number): number => Math.round(amount * 100);

// Expected values here are worked out by hand from the IRS figures. They are
// not imported from the data file, so a typo there makes a test fail.

describe("example households", () => {
  it("married, $380,000 salary, $120,000 vest: owes $7,540 more", () => {
    const result = calculateVestTax({
      filingStatus: "marriedFilingJointly",
      salaryCents: dollars(380_000),
      vestCents: dollars(120_000),
    });

    expect(result).toEqual({
      taxableIncomeBeforeCents: dollars(347_800),
      taxableIncomeAfterCents: dollars(467_800),
      brackets: [
        { ratePercent: 24, amountCents: dollars(55_750), taxCents: dollars(13_380) },
        { ratePercent: 32, amountCents: dollars(64_250), taxCents: dollars(20_560) },
      ],
      federalTaxCents: dollars(33_940),
      withheldCents: dollars(26_400),
      shortfallCents: dollars(7_540),
    });
  });

  it("married, $150,000 salary, $50,000 vest: withholding is exact", () => {
    const result = calculateVestTax({
      filingStatus: "marriedFilingJointly",
      salaryCents: dollars(150_000),
      vestCents: dollars(50_000),
    });

    expect(result).toEqual({
      taxableIncomeBeforeCents: dollars(117_800),
      taxableIncomeAfterCents: dollars(167_800),
      brackets: [
        { ratePercent: 22, amountCents: dollars(50_000), taxCents: dollars(11_000) },
      ],
      federalTaxCents: dollars(11_000),
      withheldCents: dollars(11_000),
      shortfallCents: 0,
    });
  });

  it("married, $80,000 salary, $20,000 vest: $2,000 too much withheld", () => {
    const result = calculateVestTax({
      filingStatus: "marriedFilingJointly",
      salaryCents: dollars(80_000),
      vestCents: dollars(20_000),
    });

    expect(result).toEqual({
      taxableIncomeBeforeCents: dollars(47_800),
      taxableIncomeAfterCents: dollars(67_800),
      brackets: [
        { ratePercent: 12, amountCents: dollars(20_000), taxCents: dollars(2_400) },
      ],
      federalTaxCents: dollars(2_400),
      withheldCents: dollars(4_400),
      shortfallCents: dollars(-2_000),
    });
  });

  it("single, $200,000 salary, $50,000 vest: owes $3,570 more", () => {
    const result = calculateVestTax({
      filingStatus: "single",
      salaryCents: dollars(200_000),
      vestCents: dollars(50_000),
    });

    expect(result).toEqual({
      taxableIncomeBeforeCents: dollars(183_900),
      taxableIncomeAfterCents: dollars(233_900),
      brackets: [
        { ratePercent: 24, amountCents: dollars(17_875), taxCents: dollars(4_290) },
        { ratePercent: 32, amountCents: dollars(32_125), taxCents: dollars(10_280) },
      ],
      federalTaxCents: dollars(14_570),
      withheldCents: dollars(11_000),
      shortfallCents: dollars(3_570),
    });
  });
});

describe("bracket edges", () => {
  const SINGLE_DEDUCTION = 16_100;
  const MARRIED_DEDUCTION = 32_200;

  const edges: {
    filingStatus: FilingStatus;
    deduction: number;
    edge: number;
    below: number;
    above: number;
  }[] = [
    { filingStatus: "single", deduction: SINGLE_DEDUCTION, edge: 12_400, below: 10, above: 12 },
    { filingStatus: "single", deduction: SINGLE_DEDUCTION, edge: 50_400, below: 12, above: 22 },
    { filingStatus: "single", deduction: SINGLE_DEDUCTION, edge: 105_700, below: 22, above: 24 },
    { filingStatus: "single", deduction: SINGLE_DEDUCTION, edge: 201_775, below: 24, above: 32 },
    { filingStatus: "single", deduction: SINGLE_DEDUCTION, edge: 256_225, below: 32, above: 35 },
    { filingStatus: "single", deduction: SINGLE_DEDUCTION, edge: 640_600, below: 35, above: 37 },
    { filingStatus: "marriedFilingJointly", deduction: MARRIED_DEDUCTION, edge: 24_800, below: 10, above: 12 },
    { filingStatus: "marriedFilingJointly", deduction: MARRIED_DEDUCTION, edge: 100_800, below: 12, above: 22 },
    { filingStatus: "marriedFilingJointly", deduction: MARRIED_DEDUCTION, edge: 211_400, below: 22, above: 24 },
    { filingStatus: "marriedFilingJointly", deduction: MARRIED_DEDUCTION, edge: 403_550, below: 24, above: 32 },
    { filingStatus: "marriedFilingJointly", deduction: MARRIED_DEDUCTION, edge: 512_450, below: 32, above: 35 },
    { filingStatus: "marriedFilingJointly", deduction: MARRIED_DEDUCTION, edge: 768_700, below: 35, above: 37 },
  ];

  // Start $100 below the edge and vest $200, so $100 falls on each side.
  it.each(edges)(
    "$filingStatus: splits a vest that crosses $edge",
    ({ filingStatus, deduction, edge, below, above }) => {
      const result = calculateVestTax({
        filingStatus,
        salaryCents: dollars(edge + deduction - 100),
        vestCents: dollars(200),
      });

      expect(result.brackets).toEqual([
        // At $100, the tax in dollars equals the rate.
        { ratePercent: below, amountCents: dollars(100), taxCents: dollars(below) },
        { ratePercent: above, amountCents: dollars(100), taxCents: dollars(above) },
      ]);
    },
  );

  it("uses only the lower rate when the vest ends exactly on an edge", () => {
    const result = calculateVestTax({
      filingStatus: "single",
      salaryCents: dollars(27_500), // taxable $11,400
      vestCents: dollars(1_000), // ends at $12,400
    });

    expect(result.brackets).toEqual([
      { ratePercent: 10, amountCents: dollars(1_000), taxCents: dollars(100) },
    ]);
  });

  it("uses only the higher rate when the vest starts exactly on an edge", () => {
    const result = calculateVestTax({
      filingStatus: "single",
      salaryCents: dollars(28_500), // taxable $12,400
      vestCents: dollars(1_000),
    });

    expect(result.brackets).toEqual([
      { ratePercent: 12, amountCents: dollars(1_000), taxCents: dollars(120) },
    ]);
  });

  it("handles the maximum $1,000,000 vest across all seven brackets", () => {
    const result = calculateVestTax({
      filingStatus: "single",
      salaryCents: dollars(16_100), // taxable $0
      vestCents: dollars(1_000_000),
    });

    expect(result.brackets.map((b) => b.ratePercent)).toEqual([10, 12, 22, 24, 32, 35, 37]);
    expect(result.federalTaxCents).toBe(dollars(325_957.25));
    expect(result.withheldCents).toBe(dollars(220_000));
    expect(result.shortfallCents).toBe(dollars(105_957.25));
  });
});

describe("low salaries and small amounts", () => {
  it("lets unused standard deduction reduce the tax on the vest", () => {
    const result = calculateVestTax({
      filingStatus: "single",
      salaryCents: dollars(10_000), // $6,100 of deduction left over
      vestCents: dollars(10_000),
    });

    expect(result.taxableIncomeBeforeCents).toBe(0);
    expect(result.taxableIncomeAfterCents).toBe(dollars(3_900));
    expect(result.federalTaxCents).toBe(dollars(390));
    expect(result.shortfallCents).toBe(dollars(-1_810));
  });

  it("charges no tax when the deduction covers salary and vest", () => {
    const result = calculateVestTax({
      filingStatus: "single",
      salaryCents: 0,
      vestCents: dollars(5_000),
    });

    expect(result.taxableIncomeAfterCents).toBe(0);
    expect(result.brackets).toEqual([]);
    expect(result.federalTaxCents).toBe(0);
    expect(result.shortfallCents).toBe(dollars(-1_100));
  });

  it("returns zeros for a $0 vest", () => {
    const result = calculateVestTax({
      filingStatus: "single",
      salaryCents: dollars(200_000),
      vestCents: 0,
    });

    expect(result).toEqual({
      taxableIncomeBeforeCents: dollars(183_900),
      taxableIncomeAfterCents: dollars(183_900),
      brackets: [],
      federalTaxCents: 0,
      withheldCents: 0,
      shortfallCents: 0,
    });
  });

  it("rounds each bracket to the cent, so the lines add up to the total", () => {
    const result = calculateVestTax({
      filingStatus: "single",
      salaryCents: dollars(28_500) - 5, // 5 cents below the 12% edge
      vestCents: 10,
    });

    // 0.5 and 0.6 of a cent each round to 1. Rounding only the sum (1.1) gives 1.
    expect(result.brackets.map((b) => b.taxCents)).toEqual([1, 1]);
    expect(result.federalTaxCents).toBe(2);
    expect(result.withheldCents).toBe(2); // 2.2 cents
  });
});

describe("invalid inputs", () => {
  const valid: VestTaxInput = {
    filingStatus: "single",
    salaryCents: dollars(200_000),
    vestCents: dollars(50_000),
  };

  const badAmounts = [
    { name: "negative", value: -1 },
    { name: "a fraction of a cent", value: 100.5 },
    { name: "NaN", value: Number.NaN },
    { name: "Infinity", value: Number.POSITIVE_INFINITY },
    { name: "too large to be exact", value: Number.MAX_SAFE_INTEGER + 1 },
  ];

  // Checking the message proves the right rule rejected the input.
  it.each(badAmounts)("rejects a salary that is $name", ({ value }) => {
    expect(() => calculateVestTax({ ...valid, salaryCents: value })).toThrow(/salaryCents/);
  });

  it.each(badAmounts)("rejects a vest that is $name", ({ value }) => {
    expect(() => calculateVestTax({ ...valid, vestCents: value })).toThrow(/vestCents/);
  });

  it("rejects a vest one cent over $1,000,000", () => {
    expect(() =>
      calculateVestTax({ ...valid, vestCents: dollars(1_000_000) + 1 }),
    ).toThrow(/\$1,000,000/);
  });

  it("rejects an unknown filing status", () => {
    // Types vanish at runtime, so bad data from a database could still get here.
    const filingStatus = "headOfHousehold" as FilingStatus;
    expect(() => calculateVestTax({ ...valid, filingStatus })).toThrow(/filing status/i);
  });
});
