import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { requireEnv } from "./requireEnv.ts";

/** Signs a user in and returns a database client that acts as that user. */
export async function signIn(email: string, password: string): Promise<SupabaseClient> {
  // The publishable key follows the access rules. Never use the secret key here.
  // A new client per sign-in keeps one user's session from reaching another user.
  const client = createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_PUBLISHABLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`Sign-in failed: ${error.message}`, { cause: error });

  return client;
}
