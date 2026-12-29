import type { AnswerReply } from "../../src/shared/explanation.ts";
import type { HistoryEntry } from "../../src/shared/history.ts";
import { supabase } from "./supabase.ts";

/** Sends one question and returns the answer and what its numbers mean. */
export function askServer(question: string): Promise<AnswerReply> {
  return callServer("/api/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question }),
  });
}

/** Gets the signed-in user's past questions, newest first. */
export async function fetchHistory(): Promise<HistoryEntry[]> {
  const { entries } = await callServer<{ entries: HistoryEntry[] }>("/api/history");
  return entries;
}

/** Calls our server as the signed-in user. "T" is the type of reply we expect. */
async function callServer<T>(path: string, options: RequestInit = {}): Promise<T> {
  // getSession renews the token first if it's about to expire.
  const { data } = await supabase.auth.getSession();
  const headers = {
    ...options.headers,
    Authorization: `Bearer ${data.session?.access_token ?? ""}`,
  };

  const response = await fetch(path, { ...options, headers }).catch(() => {
    throw new Error("Couldn't reach the server. Please try again.");
  });

  // If the reply isn't JSON, use null and show the general message.
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) {
    throw new Error(body?.error ?? "Something went wrong. Please try again.");
  }
  return body;
}
