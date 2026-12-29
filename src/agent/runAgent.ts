import type { Household } from "../db/getHousehold.ts";
import type { ToolCall } from "../shared/history.ts";
import { createVestAgent } from "./vestAgent.ts";

/**
 * Sends one question to the AI and returns what it wrote, which hasn't been
 * checked yet. Reports each tool call as it happens, so the calls are still
 * known if a later step fails.
 */
export async function runAgent(
  readHousehold: () => Promise<Household | null>,
  question: string,
  onToolCall: (call: ToolCall) => void,
) {
  const result = await createVestAgent(readHousehold).generate(question, {
    onStepFinish: ({ toolCalls, toolResults }) => {
      const calls = toolCalls.map((call) => call.payload);
      const results = toolResults.map((toolResult) => toolResult.payload);
      pairToolCalls(calls, results).forEach(onToolCall);
    },
  });

  // "stop" means the AI finished normally, not cut off, refused or out of steps.
  if (result.finishReason !== "stop") {
    throw new Error(`The AI didn't finish its answer: ${result.finishReason}`);
  }
  return { draft: result.text, usage: result.totalUsage };
}

/** Matches each call with its result. A tool that crashed has a call but no result. */
export function pairToolCalls(
  calls: { toolCallId: string; toolName: string; args?: unknown }[],
  results: { toolCallId: string; result: unknown }[],
): ToolCall[] {
  return calls.map(({ toolCallId, toolName, args }) => {
    const match = results.find((item) => item.toolCallId === toolCallId);
    return {
      name: toolName,
      input: args,
      result: match ? match.result : { error: "This tool call failed." },
    };
  });
}
