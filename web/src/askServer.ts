import { supabase } from "./supabase.ts";

/** Sends one question to our server and returns the answer. */
export async function askServer(question: string): Promise<string> {
  // getSession renews the token first if it's about to expire.
  const { data } = await supabase.auth.getSession();

  const response = await fetch("/api/ask", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${data.session?.access_token ?? ""}`,
    },
    body: JSON.stringify({ question }),
  }).catch(() => {
    throw new Error("Couldn't reach the server. Please try again.");
  });

  // If the reply isn't JSON, use an empty object and show the general message.
  const body: { answer?: string; error?: string } = await response.json().catch(() => ({}));
  if (!response.ok || !body.answer) {
    throw new Error(body.error ?? "Something went wrong. Please try again.");
  }
  return body.answer;
}
