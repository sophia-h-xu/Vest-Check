// Adds three made-up users and their households. Run it with: npm run seed
// Safe to run again: it deletes these three test users and starts fresh.
import { createClient } from "@supabase/supabase-js";
import type { FilingStatus } from "../src/calculator/taxYear2026.ts";
import { requireEnv } from "../src/db/requireEnv.ts";

interface TestHousehold {
  email: string;
  name: string;
  filingStatus: FilingStatus;
  salaryCents: number;
  vestCents: number;
}

// example.com is reserved for examples, so these can't be real people.
const TEST_HOUSEHOLDS: TestHousehold[] = [
  {
    email: "user-a@example.com",
    name: "Household A",
    filingStatus: "marriedFilingJointly",
    salaryCents: 380_000_00,
    vestCents: 120_000_00,
  },
  {
    email: "user-b@example.com",
    name: "Household B",
    filingStatus: "marriedFilingJointly",
    salaryCents: 80_000_00,
    vestCents: 20_000_00,
  },
  {
    email: "user-c@example.com",
    name: "Household C",
    filingStatus: "single",
    salaryCents: 200_000_00,
    vestCents: 50_000_00,
  },
];
const VEST_DATE = "2026-03-15";

const password = requireEnv("TEST_USER_PASSWORD");

// The secret key skips every access rule. Use it only here, never in the app.
const admin = createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_SECRET_KEY"), {
  auth: { persistSession: false, autoRefreshToken: false },
});

const { data: existing, error: listError } = await admin.auth.admin.listUsers();
if (listError) throw listError;

for (const household of TEST_HOUSEHOLDS) {
  const oldUser = existing.users.find((user) => user.email === household.email);
  if (oldUser) {
    // The database deletes their household and vests too ("on delete cascade").
    const { error } = await admin.auth.admin.deleteUser(oldUser.id);
    if (error) throw error;
  }

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: household.email,
    password,
    // These inboxes don't exist, so mark the address as already confirmed.
    email_confirm: true,
  });
  if (createError) throw createError;

  const { data: row } = await admin
    .from("households")
    .insert({
      user_id: created.user.id,
      name: household.name,
      filing_status: household.filingStatus,
      salary_cents: household.salaryCents,
    })
    .select("id")
    .single()
    .throwOnError();

  await admin
    .from("vests")
    .insert({ household_id: row.id, vest_date: VEST_DATE, value_cents: household.vestCents })
    .throwOnError();

  console.log(`Added ${household.name} (${household.email})`);
}
