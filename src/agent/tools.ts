import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import { calculateVestTax } from "../calculator/calculateVestTax.ts";
import { TAX_YEAR_2026, type FilingStatus } from "../calculator/taxYear2026.ts";
import type { Household } from "../db/getHousehold.ts";
import { formatMoney } from "./formatMoney.ts";

/** What getHousehold returns. Amounts are text, such as "$380,000.00". */
export interface HouseholdResult {
  name: string;
  filingStatus: string;
  salary: string;
  vests: { vestDate: string; value: string }[];
}

/** What calculateShortfall returns. */
export interface ShortfallResult {
  taxYear: number;
  vestDate: string;
  vestValue: string;
  taxableIncomeBeforeVest: string;
  taxableIncomeAfterVest: string;
  brackets: { rate: string; amountTaxed: string; tax: string }[];
  federalTaxOnVest: string;
  withheldAt22Percent: string;
  outcome: "owes more tax" | "too much was withheld" | "withholding was exact";
  /** Always positive. "outcome" says which way it goes. */
  difference: string;
}

const FILING_STATUS_TEXT: Record<FilingStatus, string> = {
  single: "single",
  marriedFilingJointly: "married filing jointly",
};

/**
 * Builds the agent's two tools for one signed-in user.
 *
 * The caller passes a function that already knows whose household to read, so
 * the AI never supplies a user, a household or a dollar amount. Results are
 * ready-made text, so the AI only has to copy them.
 */
export function createVestTools(readHousehold: () => Promise<Household | null>) {
  const getHousehold = createTool({
    id: "getHousehold",
    description:
      "Gets the signed-in user's household: filing status, salary, and the date and value of each stock vest.",
    // "strict" rejects any extra input, such as a user ID.
    inputSchema: z.strictObject({}),
    execute: async () => {
      const household = await readHousehold();
      if (!household) return { error: "This user has no household on file." };

      return {
        name: household.name,
        filingStatus: FILING_STATUS_TEXT[household.filingStatus],
        salary: formatMoney(household.salaryCents),
        vests: household.vests.map((vest) => ({
          vestDate: vest.vestDate,
          value: formatMoney(vest.valueCents),
        })),
      } satisfies HouseholdResult;
    },
  });

  const calculateShortfall = createTool({
    id: "calculateShortfall",
    description:
      "Calculates the federal income tax on one of the signed-in user's vests, the amount withheld, and the difference. Get the vest date from getHousehold first.",
    inputSchema: z.strictObject({
      vestDate: z.iso.date().describe("The vest's date, like 2026-03-15"),
    }),
    execute: async ({ vestDate }) => {
      const household = await readHousehold();
      if (!household) return { error: "This user has no household on file." };

      const vests = household.vests.filter((vest) => vest.vestDate === vestDate);
      if (vests.length === 0) return { error: `There is no vest on ${vestDate}.` };

      const { taxYear } = TAX_YEAR_2026;
      if (!vestDate.startsWith(`${taxYear}-`)) {
        return { error: `Only ${taxYear} vests can be calculated.` };
      }

      const vestCents = vests.reduce((total, vest) => total + vest.valueCents, 0);
      const result = calculateVestTax({
        filingStatus: household.filingStatus,
        salaryCents: household.salaryCents,
        vestCents,
      });

      return {
        taxYear,
        vestDate,
        vestValue: formatMoney(vestCents),
        taxableIncomeBeforeVest: formatMoney(result.taxableIncomeBeforeCents),
        taxableIncomeAfterVest: formatMoney(result.taxableIncomeAfterCents),
        brackets: result.brackets.map((bracket) => ({
          rate: `${bracket.ratePercent}%`,
          amountTaxed: formatMoney(bracket.amountCents),
          tax: formatMoney(bracket.taxCents),
        })),
        federalTaxOnVest: formatMoney(result.federalTaxCents),
        withheldAt22Percent: formatMoney(result.withheldCents),
        outcome: describeOutcome(result.shortfallCents),
        difference: formatMoney(Math.abs(result.shortfallCents)),
      } satisfies ShortfallResult;
    },
  });

  return { getHousehold, calculateShortfall };
}

function describeOutcome(shortfallCents: number): ShortfallResult["outcome"] {
  if (shortfallCents > 0) return "owes more tax";
  if (shortfallCents < 0) return "too much was withheld";
  return "withholding was exact";
}
