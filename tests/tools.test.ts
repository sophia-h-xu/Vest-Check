// Tests the agent's tools directly, without calling an AI model or a database.
import { describe, expect, it } from "vitest";
import { formatMoney } from "../src/agent/formatMoney.ts";
import { createVestTools } from "../src/agent/tools.ts";
import type { Household } from "../src/db/getHousehold.ts";

const HOUSEHOLD_A: Household = {
  name: "Household A",
  filingStatus: "marriedFilingJointly",
  salaryCents: 380_000_00,
  vests: [{ vestDate: "2026-03-15", valueCents: 120_000_00 }],
};

/** Builds the tools with a made-up household in place of the database. */
const toolsFor = (household: Household | null) => createVestTools(async () => household);

type VestTool = ReturnType<typeof createVestTools>["getHousehold" | "calculateShortfall"];

/** Runs a tool the way the agent does. "unknown" lets tests pass in bad input. */
async function run(tool: VestTool, input: unknown): Promise<unknown> {
  const execute = tool.execute as (input: unknown, context: object) => Promise<unknown>;
  return execute(input, {});
}

/** Lists the inputs that the AI is told a tool accepts. */
function inputNames(tool: VestTool): string[] {
  const schema = tool.inputSchema?.["~standard"].jsonSchema.input({ target: "draft-07" });
  return Object.keys(schema?.properties ?? {});
}

describe("formatMoney", () => {
  it.each([
    [754_000, "$7,540.00"],
    [-200_000, "-$2,000.00"],
    [0, "$0.00"],
    [5, "$0.05"],
    [325_957_25, "$325,957.25"],
  ])("formats %i cents as %s", (cents, expected) => {
    expect(formatMoney(cents)).toBe(expected);
  });
});

describe("getHousehold tool", () => {
  it("returns the household with amounts as text", async () => {
    const result = await run(toolsFor(HOUSEHOLD_A).getHousehold, {});

    expect(result).toEqual({
      name: "Household A",
      filingStatus: "married filing jointly",
      salary: "$380,000.00",
      vests: [{ vestDate: "2026-03-15", value: "$120,000.00" }],
    });
  });

  it("explains when the user has no household", async () => {
    const result = await run(toolsFor(null).getHousehold, {});

    expect(result).toEqual({ error: "This user has no household on file." });
  });
});

describe("calculateShortfall tool", () => {
  it("returns the full calculation for household A", async () => {
    const result = await run(toolsFor(HOUSEHOLD_A).calculateShortfall, { vestDate: "2026-03-15" });

    expect(result).toEqual({
      taxYear: 2026,
      vestDate: "2026-03-15",
      vestValue: "$120,000.00",
      taxableIncomeBeforeVest: "$347,800.00",
      taxableIncomeAfterVest: "$467,800.00",
      brackets: [
        { rate: "24%", amountTaxed: "$55,750.00", tax: "$13,380.00" },
        { rate: "32%", amountTaxed: "$64,250.00", tax: "$20,560.00" },
      ],
      federalTaxOnVest: "$33,940.00",
      withheldAt22Percent: "$26,400.00",
      outcome: "owes more tax",
      difference: "$7,540.00",
    });
  });

  // The outcome is in words, so the AI never has to interpret a minus sign.
  it.each([
    { salaryCents: 80_000_00, vestCents: 20_000_00, outcome: "too much was withheld", difference: "$2,000.00" },
    { salaryCents: 150_000_00, vestCents: 50_000_00, outcome: "withholding was exact", difference: "$0.00" },
  ])("says '$outcome'", async ({ salaryCents, vestCents, outcome, difference }) => {
    const household: Household = {
      ...HOUSEHOLD_A,
      salaryCents,
      vests: [{ vestDate: "2026-03-15", valueCents: vestCents }],
    };
    const result = await run(toolsFor(household).calculateShortfall, { vestDate: "2026-03-15" });

    expect(result).toMatchObject({ outcome, difference });
  });

  it("adds up vests on the same date", async () => {
    const household: Household = {
      ...HOUSEHOLD_A,
      vests: [
        { vestDate: "2026-03-15", valueCents: 100_000_00 },
        { vestDate: "2026-03-15", valueCents: 20_000_00 },
      ],
    };
    const result = await run(toolsFor(household).calculateShortfall, { vestDate: "2026-03-15" });

    expect(result).toMatchObject({ vestValue: "$120,000.00", difference: "$7,540.00" });
  });

  it("explains when there is no vest on that date", async () => {
    const result = await run(toolsFor(HOUSEHOLD_A).calculateShortfall, { vestDate: "2026-06-15" });

    expect(result).toEqual({ error: "There is no vest on 2026-06-15." });
  });

  it("refuses a vest from a year it has no tax figures for", async () => {
    const household: Household = {
      ...HOUSEHOLD_A,
      vests: [{ vestDate: "2027-03-15", valueCents: 120_000_00 }],
    };
    const result = await run(toolsFor(household).calculateShortfall, { vestDate: "2027-03-15" });

    expect(result).toEqual({ error: "Only 2026 vests can be calculated." });
  });
});

describe("the AI can't choose whose data to read or which numbers to use", () => {
  it("offers only a vest date as input", () => {
    const tools = toolsFor(HOUSEHOLD_A);

    expect(Object.keys(tools)).toEqual(["getHousehold", "calculateShortfall"]);
    expect(inputNames(tools.getHousehold)).toEqual([]);
    expect(inputNames(tools.calculateShortfall)).toEqual(["vestDate"]);
  });

  it.each([
    ["getHousehold", { userId: "someone-else" }],
    ["getHousehold", { householdId: "someone-else" }],
    ["calculateShortfall", { vestDate: "2026-03-15", householdId: "someone-else" }],
    ["calculateShortfall", { vestDate: "2026-03-15", salary: 1 }],
    ["calculateShortfall", { vestDate: "March" }],
  ] as const)("%s rejects %j without reading any data", async (name, input) => {
    let reads = 0;
    const tools = createVestTools(async () => {
      reads += 1;
      return HOUSEHOLD_A;
    });
    const result = await run(tools[name], input);

    expect(result).toMatchObject({ error: true });
    expect(reads).toBe(0);
  });
});
