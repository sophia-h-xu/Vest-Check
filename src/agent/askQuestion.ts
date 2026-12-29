import type { SupabaseClient } from "@supabase/supabase-js";
import { getHousehold } from "../db/getHousehold.ts";
import { createVestAgent } from "./vestAgent.ts";

/** Asks the agent one question on behalf of the user the client is signed in as. */
export async function askQuestion(client: SupabaseClient, question: string) {
  // The agent gets a function tied to this user's session, never a user ID.
  const agent = createVestAgent(() => getHousehold(client));
  const result = await agent.generate(question);

  // "stop" means the AI finished normally, not cut off, refused or out of steps.
  if (result.finishReason !== "stop") {
    throw new Error(`The AI didn't finish its answer: ${result.finishReason}`);
  }

  return {
    answer: result.text,
    toolCalls: result.toolResults.map(({ payload }) => ({
      name: payload.toolName,
      input: payload.args,
    })),
    usage: result.totalUsage,
  };
}
