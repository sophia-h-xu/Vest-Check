// Shared by the server, which writes explanations, and the web page, which shows them.

/** Where one dollar amount came from. */
export interface Explanation {
  /** The amount as the tools write it, such as "$7,540.00". */
  amount: string;
  /** What the amount is. */
  label: string;
  inputs: { label: string; value: string }[];
  /** Null for amounts that were looked up, not calculated. */
  formula: string | null;
  sources: { title: string; url?: string }[];
}

/** What the server sends back for a question. */
export interface AnswerReply {
  answer: string;
  explanations: Explanation[];
}
