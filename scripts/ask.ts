// Asks the agent a question as one of the test users. Each question costs a little.
// Run it with: npm run ask -- a "Will I owe extra tax on my March vest?"
import { createVestAgent } from "../src/agent/vestAgent.ts";
import { getHousehold } from "../src/db/getHousehold.ts";
import { requireEnv } from "../src/db/requireEnv.ts";
import { signIn } from "../src/db/signIn.ts";

const [user, question] = process.argv.slice(2);
if (!user || !["a", "b", "c"].includes(user) || !question) {
  throw new Error('Usage: npm run ask -- <a, b or c> "<question>"');
}
requireEnv("ANTHROPIC_API_KEY");

const client = await signIn(`user-${user}@example.com`, requireEnv("TEST_USER_PASSWORD"));

// The agent gets a function tied to this user's session, never a user ID.
const agent = createVestAgent(() => getHousehold(client));

const result = await agent.generate(question);

// "stop" means the AI finished normally, not cut off, refused or out of steps.
if (result.finishReason !== "stop") {
  throw new Error(`The AI didn't finish its answer: ${result.finishReason}`);
}

for (const { payload } of result.toolResults) {
  console.log(`[tool] ${payload.toolName}(${JSON.stringify(payload.args)})`);
}
console.log(`\n${result.text}\n`);
console.log("Educational demo, not tax advice.");
console.log(
  `[usage] ${result.totalUsage.inputTokens} input tokens, ${result.totalUsage.outputTokens} output tokens`,
);
