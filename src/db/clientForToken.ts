import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { requireEnv } from "./requireEnv.ts";

/**
 * Checks a sign-in token from the browser. Returns a database client that acts
 * as that user, or null if the token is invalid or expired.
 */
export async function clientForToken(token: string): Promise<SupabaseClient | null> {
  // Like signIn, this uses the publishable key, so the access rules apply.
  const client = createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_PUBLISHABLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
    // Sent with every database request, so Postgres knows who is asking.
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  // Supabase checks the token's signature and that the user still exists.
  const { error } = await client.auth.getUser(token);
  if (!error) return client;

  // 4xx means Supabase rejected the token. Anything else is an outage.
  if (error.status && error.status >= 400 && error.status < 500) return null;
  throw error;
}
