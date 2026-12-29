// Shared by the server, which reads the log, and the web page, which shows it.

/** One tool call the AI made. */
export interface ToolCall {
  name: string;
  input: unknown;
  result: unknown;
}

/** "shown" passed the number check, "blocked" failed it, "error" never got an answer. */
export type Outcome = "shown" | "blocked" | "error";

/** One past question, as its user is allowed to see it. */
export interface HistoryEntry {
  id: string;
  /** When it was asked, as text like "2026-12-29T21:30:00+00:00". */
  createdAt: string;
  question: string;
  toolCalls: ToolCall[];
  outcome: Outcome;
  /** What the user saw, or null if something broke. */
  answer: string | null;
  unverifiedAmounts: string[];
}
