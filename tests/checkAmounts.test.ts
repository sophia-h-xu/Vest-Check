import { describe, expect, it } from "vitest";
import { BLOCKED_ANSWER, checkAmounts, releaseAnswer } from "../src/agent/checkAmounts.ts";

/** What the two tools return for household A, shortened. */
const TOOL_RESULTS = [
  { salary: "$380,000.00", vests: [{ vestDate: "2026-03-15", value: "$120,000.00" }] },
  {
    taxYear: 2026,
    brackets: [{ rate: "24%", amountTaxed: "$55,750.00", tax: "$13,380.00" }],
    federalTaxOnVest: "$33,940.00",
    withheldAt22Percent: "$26,400.00",
    outcome: "owes more tax",
    difference: "$7,540.00",
  },
];

describe("answers that pass", () => {
  it.each([
    ["exact amounts", "You owe $7,540.00 more: $33,940.00 in tax minus $26,400.00 withheld."],
    ["the same amount without cents", "You owe $7,540 more."],
    ["an amount at the end of a sentence", "The tax is $33,940."],
    ["an amount nested inside a tool result", "The 24% bracket adds $13,380.00."],
    ["the word dollars instead of a sign", "You owe 7,540 dollars more."],
    ["dates, years, percentages and form names", "On March 15, 2026 (2026-03-15), 22% was withheld. See Form 1040 or your 401k."],
    ["everyday words that contain number words", "Someone often owes a bit more. One vest, two brackets."],
    ["no amounts at all", "I can only see your own household."],
  ])("%s", (_name, answer) => {
    expect(checkAmounts(answer, TOOL_RESULTS)).toEqual({ passed: true, unverified: [] });
  });
});

describe("answers that are blocked", () => {
  it.each([
    ["a made-up amount", "You owe $9,999.00.", ["$9,999.00"]],
    ["an amount that is one cent off", "You owe $7,540.01.", ["$7,540.01"]],
    ["a rounded amount", "You owe about $7,500.", ["$7,500"]],
    ["amounts the AI added up", "In total that's $60,340.00.", ["$60,340.00"]],
    ["a shortened amount, even if it's close", "You owe about $7.5k.", ["$7.5k"]],
    ["a shortened amount with no dollar sign", "Your vest was 120k.", ["120k"]],
    ["millions", "The limit is $1 million.", ["$1 million"]],
    ["an amount with no dollar sign", "You owe 9,999.00 more.", ["9,999.00"]],
    ["a long number with no commas", "You owe 99990 more.", ["99990"]],
    ["a four-digit number that isn't a year", "You owe 7500 more.", ["7500"]],
    ["a minus sign after the dollar sign", "The difference is $-7,540.00.", ["$-7,540.00"]],
    ["misplaced commas", "You owe $75,40.00.", ["$75,40.00"]],
    ["a small amount in words", "You owe fifty dollars.", ["fifty"]],
    ["dollars as a word", "You owe 9999 dollars.", ["9999 dollars"]],
    ["USD", "You owe USD 9,999.", ["USD 9,999"]],
    ["an amount spelled out in words", "You owe seven thousand dollars.", ["seven thousand"]],
    ["a minus sign the tools didn't return", "The difference is -$7,540.00.", ["-$7,540.00"]],
    ["fractions of a cent", "You owe $7,540.004.", ["$7,540.004"]],
  ])("%s", (_name, answer, unverified) => {
    expect(checkAmounts(answer, TOOL_RESULTS)).toEqual({ passed: false, unverified });
  });

  it("one wrong amount among correct ones", () => {
    const answer = "Tax is $33,940.00, withheld is $26,400.00, so you owe $7,450.00.";
    expect(checkAmounts(answer, TOOL_RESULTS)).toEqual({ passed: false, unverified: ["$7,450.00"] });
  });

  it("any amount when no tool was called", () => {
    expect(checkAmounts("You owe $7,540.00.", [])).toEqual({
      passed: false,
      unverified: ["$7,540.00"],
    });
  });

  // A rejected tool call quotes the AI's own input back in its error message.
  // That must not turn a number the AI made up into a trusted one.
  it("an amount that appears only in a tool's error message", () => {
    const results = [{ error: true, message: 'Provided arguments: { "salary": "$9,999.00" }' }];
    expect(checkAmounts("Your salary is $9,999.00.", results).passed).toBe(false);
  });
});

describe("releaseAnswer", () => {
  it("returns a verified answer unchanged", () => {
    const draft = "You owe $7,540.00 more.";
    expect(releaseAnswer(draft, TOOL_RESULTS).answer).toBe(draft);
  });

  it("replaces the whole answer when any amount is unverified", () => {
    const { answer, check } = releaseAnswer("You owe $7,540.00, or about $7,500.", TOOL_RESULTS);

    expect(answer).toBe(BLOCKED_ANSWER);
    expect(answer).toMatch(/couldn't verify/);
    expect(answer).not.toContain("$");
    expect(check.unverified).toEqual(["$7,500"]);
  });
});
