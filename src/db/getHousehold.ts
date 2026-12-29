import type { SupabaseClient } from "@supabase/supabase-js";
import type { FilingStatus } from "../calculator/taxYear2026.ts";

export interface Household {
  name: string;
  filingStatus: FilingStatus;
  salaryCents: number;
  vests: Vest[];
}

export interface Vest {
  /** Year, month and day, like "2026-03-15". */
  vestDate: string;
  valueCents: number;
}

/**
 * Reads the signed-in user's household, or null if they don't have one.
 * It takes no user or household ID, so a caller can't ask for someone else's.
 */
export async function getHousehold(client: SupabaseClient): Promise<Household | null> {
  // There's no user filter here because the database adds it: see the policies
  // in supabase/migrations. Each user can have only one household.
  const { data } = await client
    .from("households")
    .select("name, filing_status, salary_cents, vests (vest_date, value_cents)")
    .order("vest_date", { referencedTable: "vests" })
    .maybeSingle()
    .throwOnError();

  if (!data) return null;

  // The database uses snake_case names and TypeScript uses camelCase.
  return {
    name: data.name,
    filingStatus: data.filing_status,
    salaryCents: data.salary_cents,
    vests: data.vests.map((vest) => ({
      vestDate: vest.vest_date,
      valueCents: vest.value_cents,
    })),
  };
}
