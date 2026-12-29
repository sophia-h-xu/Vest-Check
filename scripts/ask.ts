// Asks the agent a question as one of the test users. Each question costs a little.
// Run it with: npm run ask -- a "Will I owe extra tax on my March vest?"
import { askQuestion } from "../src/agent/askQuestion.ts";
import { requireEnv } from "../src/db/requireEnv.ts";
import { signIn } from "../src/db/signIn.ts";

const [user, question] = process.argv.slice(2);
if (!user || !["a", "b", "c"].includes(user) || !question) {
  throw new Error('Usage: npm run ask -- <a, b or c> "<question>"');
}
requireEnv("ANTHROPIC_API_KEY");

const client = await signIn(`user-${user}@example.com`, requireEnv("TEST_USER_PASSWORD"));
const { answer, draft, check, toolCalls, usage } = await askQuestion(client, question);

for (const { name, input } of toolCalls) {
  console.log(`[tool] ${name}(${JSON.stringify(input)})`);
}
console.log(`\n${answer}\n`);
console.log(check.passed ? "[check] passed" : `[check] BLOCKED: ${check.unverified.join(", ")}`);
if (!check.passed) console.log(`[draft, never shown to users]\n${draft}\n`);
console.log("Educational demo, not tax advice.");
console.log(`[usage] ${usage.inputTokens} input tokens, ${usage.outputTokens} output tokens`);
