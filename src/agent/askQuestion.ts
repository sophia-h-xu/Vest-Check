import type { SupabaseClient } from "@supabase/supabase-js";
import { saveAuditEntry, type AuditEntry } from "../db/auditLog.ts";
import { getHousehold, type Household } from "../db/getHousehold.ts";
import type { ToolCall } from "../shared/history.ts";
import { releaseAnswer } from "./checkAmounts.ts";
import { explainAmounts } from "./explainAmounts.ts";
import { runAgent } from "./runAgent.ts";

/** The parts that use the AI or the database. Tests pass in fakes. */
export interface AskServices {
  runAgent: (
    ...args: Parameters<typeof runAgent>
  ) => Promise<{ draft: string; usage: { inputTokens?: number; outputTokens?: number } }>;
  getHousehold: typeof getHousehold;
  saveAuditEntry: typeof saveAuditEntry;
}

/**
 * Asks the agent one question on behalf of the user the client is signed in as.
 * Checks the answer and saves everything to the audit log before returning it.
 */
export async function askQuestion(
  client: SupabaseClient,
  question: string,
  services: AskServices = { runAgent, getHousehold, saveAuditEntry },
) {
  // The agent gets a function tied to this user's session, never a user ID.
  // It reads the household once, so the tools and explanations use the same data.
  let reading: Promise<Household | null> | undefined;
  const readHousehold = () => (reading ??= services.getHousehold(client));

  const toolCalls: ToolCall[] = [];
  const save = (entry: Omit<AuditEntry, "question" | "toolCalls">) =>
    services.saveAuditEntry(client, { question, toolCalls, ...entry });

  let reply;
  try {
    const { draft, usage } = await services.runAgent(readHousehold, question, (call) => {
      toolCalls.push(call);
    });

    const toolResults = toolCalls.map((call) => call.result);
    const { answer, check } = releaseAnswer(draft, toolResults);
    const household = check.passed ? await readHousehold() : null;
    const explanations = household ? explainAmounts(household, toolResults) : [];
    reply = { answer, explanations, draft, check, toolCalls, usage };
  } catch (error) {
    // Save the failure too. If even that fails, still report the original problem.
    await save({
      outcome: "error",
      answer: null,
      draft: null,
      unverifiedAmounts: [],
      error: error instanceof Error ? error.message : String(error),
    }).catch((saveError) => console.error("Couldn't save to the audit log:", saveError));
    throw error;
  }

  // If this fails, it throws, so nobody sees an answer that wasn't recorded.
  await save({
    outcome: reply.check.passed ? "shown" : "blocked",
    answer: reply.answer,
    draft: reply.draft,
    unverifiedAmounts: reply.check.unverified,
    error: null,
  });
  return reply;
}
