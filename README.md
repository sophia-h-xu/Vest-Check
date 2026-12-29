# Vest Check

> **Educational demo, not tax advice.** Uses made-up data only.

Estimates whether the flat 22% federal withholding on an RSU vest covers the federal income tax on it.

## Setup

Requires Node.js 22.18+ (22.x), 24.x, or 26+.

```bash
npm ci
npm test
npm run typecheck
```

## Database

Three made-up households live in Supabase. Row Level Security lets each signed-in user read only their own.

1. Create a Supabase project and run the SQL files in `supabase/migrations` in its SQL Editor, oldest first.
2. Copy `.env.example` to `.env` and fill it in. Never commit `.env`.
3. Add the test users, then check the access rules:

```bash
npm run seed
npm run test:db
```

## Ask the agent

A Claude model, run by Mastra, answers questions with two tools. `getHousehold` reads the signed-in user's data, and `calculateShortfall` runs the calculator. Neither accepts a user or household ID, and the AI never does the math.

Add a Claude API key to `.env`, then ask as test user a, b or c. Each question costs a fraction of a cent.

```bash
npm run ask -- a "Will I owe extra tax on my March vest?"
```

## Run the web app

React shows the sign-in and chat screens. An Express server checks the user's sign-in token, then asks the agent on their behalf. The Claude key stays on the server.

```bash
npm run build
npm run server
```

Then open http://localhost:3000 and sign in as a test user.

## How answers are checked

- **Number check:** before an answer is shown, code compares every dollar amount in it with the tool results. If any amount doesn't match, the whole answer is blocked. It can't tell when a correct number is described wrongly, or catch a small number written without a dollar sign.
- **Clickable numbers:** selecting an amount shows its inputs, formula and source. Code writes these, not the AI.
- **Audit log:** every question sent to the agent is saved with its tool calls, results, answer and check. If saving fails, the answer isn't shown. The app can't change or delete entries. Entries are saved with the user's own permissions, so a technical user could add a false entry to their own log, but not to anyone else's.

Users can see their own log under **History**. `npm run test:db` adds one test entry to user C's log each time.

## What the calculator assumes

- 2026 federal income tax only. No state or payroll tax.
- Salary and this one vest are the only income, with the standard deduction and no credits.
- Salary withholding is already correct, so the shortfall covers the vest only.
- The employer withholds a flat 22%. The IRS limit for that rate is $1,000,000 of supplemental pay per employer per calendar year. The calculator rejects a single vest over the limit, but can't see bonuses or earlier vests that also count toward it.

The IRS figures and their sources are in [`src/calculator/taxYear2026.ts`](src/calculator/taxYear2026.ts).
