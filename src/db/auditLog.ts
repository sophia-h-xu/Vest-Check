import type { SupabaseClient } from "@supabase/supabase-js";
import type { HistoryEntry, Outcome, ToolCall } from "../shared/history.ts";

/** What gets saved for each question. The database adds the user and the time. */
export interface AuditEntry {
  question: string;
  toolCalls: ToolCall[];
  outcome: Outcome;
  /** What the user saw. */
  answer: string | null;
  /** What the AI wrote, before the number check. */
  draft: string | null;
  unverifiedAmounts: string[];
  error: string | null;
}

/** Adds one entry to the signed-in user's log. Throws if it can't be saved. */
export async function saveAuditEntry(client: SupabaseClient, entry: AuditEntry): Promise<void> {
  await client
    .from("audit_log")
    .insert({
      question: entry.question,
      tool_calls: entry.toolCalls,
      outcome: entry.outcome,
      answer: entry.answer,
      draft: entry.draft,
      unverified_amounts: entry.unverifiedAmounts,
      error: entry.error,
    })
    .throwOnError();
}

/** Reads the signed-in user's latest questions, newest first. */
export async function readHistory(client: SupabaseClient): Promise<HistoryEntry[]> {
  // As in getHousehold, the database limits this to the user's own rows.
  const { data } = await client
    .from("audit_log")
    .select("id, created_at, question, tool_calls, outcome, answer, unverified_amounts")
    .order("created_at", { ascending: false })
    .limit(50)
    .throwOnError();

  return data.map((row) => ({
    id: row.id,
    createdAt: row.created_at,
    question: row.question,
    toolCalls: row.tool_calls,
    outcome: row.outcome,
    answer: row.answer,
    unverifiedAmounts: row.unverified_amounts,
  }));
}
