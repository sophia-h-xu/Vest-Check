// Tests that every question is saved, using a fake AI and a fake database.
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { askQuestion, type AskServices } from "../src/agent/askQuestion.ts";
import { BLOCKED_ANSWER } from "../src/agent/checkAmounts.ts";
import type { Household } from "../src/db/getHousehold.ts";

const CLIENT = { name: "acts as user A" } as unknown as SupabaseClient;
const QUESTION = "Will I owe extra tax on my March vest?";
const HOUSEHOLD: Household = {
  name: "Household A",
  filingStatus: "marriedFilingJointly",
  salaryCents: 380_000_00,
  vests: [{ vestDate: "2026-03-15", valueCents: 120_000_00 }],
};
const TOOL_CALL = { name: "getHousehold", input: {}, result: { salary: "$380,000.00" } };

const getHousehold = vi.fn(async () => HOUSEHOLD);
const saveAuditEntry = vi.fn<AskServices["saveAuditEntry"]>(async () => {});

/** Asks a question while the fake AI calls one tool, then replies with this text. */
function askWithReply(draft: string) {
  const runAgent: AskServices["runAgent"] = async (_readHousehold, _question, onToolCall) => {
    onToolCall(TOOL_CALL);
    return { draft, usage: {} };
  };
  return askQuestion(CLIENT, QUESTION, { runAgent, getHousehold, saveAuditEntry });
}

/** Asks a question while the fake AI calls one tool, then breaks. */
function askWithFailure() {
  const runAgent: AskServices["runAgent"] = async (_readHousehold, _question, onToolCall) => {
    onToolCall(TOOL_CALL);
    throw new Error("AI unavailable");
  };
  return askQuestion(CLIENT, QUESTION, { runAgent, getHousehold, saveAuditEntry });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("what gets saved", () => {
  it("a verified answer, as that user", async () => {
    const reply = await askWithReply("Your salary is $380,000.00.");

    expect(reply.answer).toBe("Your salary is $380,000.00.");
    expect(reply.explanations).toHaveLength(2); // The salary and the vest value.
    expect(saveAuditEntry).toHaveBeenCalledExactlyOnceWith(CLIENT, {
      question: QUESTION,
      toolCalls: [TOOL_CALL],
      outcome: "shown",
      answer: "Your salary is $380,000.00.",
      draft: "Your salary is $380,000.00.",
      unverifiedAmounts: [],
      error: null,
    });
  });

  it("a blocked answer, with what the AI wrote and what failed", async () => {
    const reply = await askWithReply("Your salary is about $400,000.");

    expect(reply.answer).toBe(BLOCKED_ANSWER);
    expect(reply.explanations).toEqual([]);
    expect(saveAuditEntry).toHaveBeenCalledExactlyOnceWith(CLIENT, {
      question: QUESTION,
      toolCalls: [TOOL_CALL],
      outcome: "blocked",
      answer: BLOCKED_ANSWER,
      draft: "Your salary is about $400,000.",
      unverifiedAmounts: ["$400,000"],
      error: null,
    });
  });

  it("a failure, with the tool calls made before it", async () => {
    await expect(askWithFailure()).rejects.toThrow("AI unavailable");

    expect(saveAuditEntry).toHaveBeenCalledExactlyOnceWith(CLIENT, {
      question: QUESTION,
      toolCalls: [TOOL_CALL],
      outcome: "error",
      answer: null,
      draft: null,
      unverifiedAmounts: [],
      error: "AI unavailable",
    });
  });
});

describe("when the log can't be saved", () => {
  it("doesn't return the answer", async () => {
    saveAuditEntry.mockRejectedValueOnce(new Error("database down"));

    await expect(askWithReply("Your salary is $380,000.00.")).rejects.toThrow("database down");
  });

  it("still reports the original problem if there was one", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    saveAuditEntry.mockRejectedValueOnce(new Error("database down"));

    await expect(askWithFailure()).rejects.toThrow("AI unavailable");
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });
});

it("reads the household once per question", async () => {
  const runAgent: AskServices["runAgent"] = async (readHousehold) => {
    await Promise.all([readHousehold(), readHousehold()]);
    return { draft: "Done.", usage: {} };
  };
  await askQuestion(CLIENT, QUESTION, { runAgent, getHousehold, saveAuditEntry });

  expect(getHousehold).toHaveBeenCalledExactlyOnceWith(CLIENT);
});
