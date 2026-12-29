import { createClient } from "@supabase/supabase-js";

// Both values are public. The page uses them only to sign in. Questions go to
// our own server, and the Claude key never leaves it.
export const supabase = createClient(
  import.meta.env.SUPABASE_URL,
  import.meta.env.SUPABASE_PUBLISHABLE_KEY,
);
