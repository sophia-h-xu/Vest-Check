import { describe, expect, it } from "vitest";
import { explainAmounts } from "../src/agent/explainAmounts.ts";
import { createVestTools } from "../src/agent/tools.ts";
import type { Household } from "../src/db/getHousehold.ts";

const VEST_DATE = "2026-03-15";

const HOUSEHOLD_A: Household = {
  name: "Household A",
  filingStatus: "marriedFilingJointly",
  salaryCents: 380_000_00,
  vests: [{ vestDate: VEST_DATE, valueCents: 120_000_00 }],
};

const HOUSEHOLD_B: Household = {
  ...HOUSEHOLD_A,
  salaryCents: 80_000_00,
  vests: [{ vestDate: VEST_DATE, valueCents: 20_000_00 }],
};

/** Runs both real tools, then explains what they returned. */
async function explain(household: Household) {
  const tools = createVestTools(async () => household);
  const run = (tool: { execute?: unknown }, input: object) =>
    (tool.execute as (input: object, context: object) => Promise<unknown>)(input, {});

  const results = [
    await run(tools.getHousehold, {}),
    await run(tools.calculateShortfall, { vestDate: VEST_DATE }),
  ];
  return { results, explanations: explainAmounts(household, results) };
}

/** Finds the explanations for one amount. */
async function find(household: Household, amount: string) {
  const { explanations } = await explain(household);
  return explanations.filter((explanation) => explanation.amount === amount);
}

/** Lists every dollar amount in a tool result. */
function amountsIn(value: unknown): string[] {
  if (typeof value === "string") return value.startsWith("$") ? [value] : [];
  if (typeof value !== "object" || value === null) return [];
  return Object.values(value).flatMap(amountsIn);
}

describe("household A", () => {
  it.each([
    ["$380,000.00", null],
    ["$120,000.00", null],
    ["$347,800.00", "$380,000.00 − $32,200.00 = $347,800.00"],
    ["$467,800.00", "$380,000.00 + $120,000.00 − $32,200.00 = $467,800.00"],
    ["$55,750.00", "$403,550.00 − $347,800.00 = $55,750.00"],
    ["$64,250.00", "$467,800.00 − $403,550.00 = $64,250.00"],
    ["$13,380.00", "$55,750.00 × 24% = $13,380.00"],
    ["$20,560.00", "$64,250.00 × 32% = $20,560.00"],
    ["$33,940.00", "$13,380.00 + $20,560.00 = $33,940.00"],
    ["$26,400.00", "$120,000.00 × 22% = $26,400.00"],
    ["$7,540.00", "$33,940.00 − $26,400.00 = $7,540.00"],
  ])("explains %s", async (amount, formula) => {
    const matches = await find(HOUSEHOLD_A, amount);

    expect(matches.map((match) => match.formula)).toEqual([formula]);
  });

  it("gives the inputs and both IRS sources for the difference", async () => {
    const [difference] = await find(HOUSEHOLD_A, "$7,540.00");

    expect(difference).toMatchObject({
      label: "Extra tax on your March 15, 2026 vest",
      inputs: [
        { label: "Federal income tax on the vest", value: "$33,940.00" },
        { label: "Withheld by your employer", value: "$26,400.00" },
      ],
    });
    expect(difference?.sources.map((source) => source.url)).toEqual([
      expect.stringMatching(/^https:\/\/www\.irs\.gov\/newsroom\//),
      expect.stringMatching(/^https:\/\/www\.irs\.gov\/pub\//),
    ]);
  });
});

describe("other cases", () => {
  it("subtracts the other way when too much was withheld", async () => {
    const [difference] = await find(HOUSEHOLD_B, "$2,000.00");

    expect(difference).toMatchObject({
      label: "Too much withheld on your March 15, 2026 vest",
      formula: "$4,400.00 − $2,400.00 = $2,000.00",
    });
  });

  // For B, the whole vest falls in one bracket, so $20,000.00 is two things.
  it("gives every meaning of an amount that has more than one", async () => {
    const formulas = (await find(HOUSEHOLD_B, "$20,000.00")).map((match) => match.formula);

    expect(formulas).toEqual([null, "$67,800.00 − $47,800.00 = $20,000.00"]);
  });

  it("explains zero taxable income when the deduction is larger than the salary", async () => {
    const household = { ...HOUSEHOLD_B, salaryCents: 10_000_00 };
    const [before] = await find(household, "$0.00");

    expect(before?.formula).toBe("$10,000.00 − $32,200.00 is below zero, so it counts as $0.00");
  });

  it("adds up vests on the same date", async () => {
    const vests = [
      { vestDate: VEST_DATE, valueCents: 100_000_00 },
      { vestDate: VEST_DATE, valueCents: 20_000_00 },
    ];
    const [total] = await find({ ...HOUSEHOLD_A, vests }, "$120,000.00");

    expect(total?.formula).toBe("$100,000.00 + $20,000.00 = $120,000.00");
  });

  it("doesn't repeat itself when a tool ran twice", async () => {
    const { results, explanations } = await explain(HOUSEHOLD_A);

    expect(explainAmounts(HOUSEHOLD_A, [...results, ...results])).toEqual(explanations);
  });

  it("has nothing to explain when a tool returned an error", () => {
    expect(explainAmounts(HOUSEHOLD_A, [{ error: "There is no vest on 2026-06-15." }])).toEqual([]);
  });

  // If someone adds a new amount to a tool and forgets to explain it, this fails.
  it.each([
    ["A", HOUSEHOLD_A],
    ["B", HOUSEHOLD_B],
    ["C", { ...HOUSEHOLD_A, filingStatus: "single", salaryCents: 200_000_00 } satisfies Household],
    ["top bracket", { ...HOUSEHOLD_A, salaryCents: 900_000_00 }],
    ["low salary", { ...HOUSEHOLD_A, salaryCents: 10_000_00 }],
  ])("explains every amount the tools return (%s)", async (_name, household) => {
    const { results, explanations } = await explain(household);
    const explained = new Set(explanations.map((explanation) => explanation.amount));

    expect(amountsIn(results).filter((amount) => !explained.has(amount))).toEqual([]);
  });
});
