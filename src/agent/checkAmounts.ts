// Checks the AI's answer before anyone sees it: every dollar amount must be one
// that a tool returned. When unsure, it blocks. A blocked correct answer is
// annoying, but a wrong number on the screen is worse.

export interface AmountCheck {
  passed: boolean;
  /** Amounts in the answer that no tool returned, exactly as the AI wrote them. */
  unverified: string[];
}

export const BLOCKED_ANSWER =
  "I couldn't verify the numbers in that answer, so I'm not showing it. Please try asking again.";

// Finds every number, along with anything around it that shows what it means.
const NUMBER = new RegExp(
  [
    /(?<![\w.,])/, // Don't start in the middle of a word or number.
    /(?<minus>[-−])?/,
    /(?<currency>(?:US)?\$\s?|USD\s?)?/,
    /(?<innerMinus>[-−])?/,
    /(?<number>\d+(?:,\d+)*(?:\.\d+)?)/,
    /(?<scale>[kmb]\b|\s?(?:thousand|million|billion)\b)?/, // 7.5k, 1 million
    /(?<dollars>\s?(?:dollars?|USD)\b)?/,
    /(?<percent>\s?(?:%|percent\b))?/,
  ]
    .map((part) => part.source)
    .join(""),
  "gi",
);

// Finds amounts spelled out in words, such as "seven thousand" or "fifty dollars".
const DIGIT_WORD =
  "(?:an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)";
const SCALE_WORD = "(?:hundred|thousand|million|billion)";
const SPELLED_OUT = new RegExp(
  `\\b${DIGIT_WORD}(?:[\\s-]+${DIGIT_WORD})*(?:[\\s-]+${SCALE_WORD}\\b(?:[\\s-]+(?:and\\s+)?(?:${DIGIT_WORD}|${SCALE_WORD})\\b)*|(?=\\s+dollars?\\b))`,
  "gi",
);

/** Checks that every dollar amount in the answer is one a tool returned. */
export function checkAmounts(answer: string, toolResults: unknown[]): AmountCheck {
  const trusted = new Set<number>();
  for (const result of toolResults) collectAmounts(result, trusted);

  const unverified: string[] = [];
  for (const match of answer.matchAll(NUMBER)) {
    if (!looksLikeMoney(match, answer)) continue;

    // A minus sign or "7.5k" is never how the tools write an amount.
    const { minus, innerMinus, scale, number = "" } = match.groups ?? {};
    const cents = minus || innerMinus || scale ? null : toCents(number);
    if (cents === null || !trusted.has(cents)) unverified.push(match[0].trim());
  }
  for (const match of answer.matchAll(SPELLED_OUT)) unverified.push(match[0]);

  return { passed: unverified.length === 0, unverified };
}

/** Returns the AI's draft if every amount checks out, or a safe message if not. */
export function releaseAnswer(draft: string, toolResults: unknown[]) {
  const check = checkAmounts(draft, toolResults);
  return { answer: check.passed ? draft : BLOCKED_ANSWER, check };
}

/** Adds every amount in a tool result to the set, however deeply it's nested. */
function collectAmounts(value: unknown, trusted: Set<number>): void {
  if (typeof value === "string") {
    // The whole text must be an amount. An error message that merely mentions
    // one doesn't count, because it may be quoting the AI.
    if (/^\$[\d,]+\.\d{2}$/.test(value)) {
      const cents = toCents(value.slice(1));
      if (cents !== null) trusted.add(cents);
    }
  } else if (typeof value === "object" && value !== null) {
    for (const child of Object.values(value)) collectAmounts(child, trusted);
  }
}

/** Decides whether a number is money, not a date, year, percentage or form name. */
function looksLikeMoney(match: RegExpExecArray, answer: string): boolean {
  const { currency, dollars, percent, scale, number = "" } = match.groups ?? {};
  if (currency || dollars) return true;
  if (percent) return false;
  if (/^40[13][kb]$/i.test(match[0])) return false; // 401k and 403b plans
  if (scale || number.includes(",") || /\.\d{2}/.test(number)) return true;

  // What's left is a plain number. Small ones are days, ages or counts.
  if (Number(number) < 1000) return false;
  const isYear = /^20\d{2}$/.test(number);
  const isFormName = /\b(?:form|publication)\s$/i.test(answer.slice(0, match.index));
  return !isYear && !isFormName;
}

/** Turns "7,540" or "7,540.00" into 754000, or null if it isn't written properly. */
function toCents(text: string): number | null {
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{2})?$/.test(text)) return null;
  const [dollars = "", cents = "00"] = text.replaceAll(",", "").split(".");
  return Number(dollars) * 100 + Number(cents);
}
