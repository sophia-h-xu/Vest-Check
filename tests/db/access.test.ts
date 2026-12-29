// These tests use the real Supabase project. Run them with: npm run test:db
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { getHousehold, type Household } from "../../src/db/getHousehold.ts";
import { requireEnv } from "../../src/db/requireEnv.ts";
import { signIn } from "../../src/db/signIn.ts";

const USER_A = "user-a@example.com";
const USER_B = "user-b@example.com";
const USER_C = "user-c@example.com";

/** Postgres's code for "permission denied". */
const PERMISSION_DENIED = "42501";

/** Signs each user in once and reuses it, to stay under Supabase's sign-in limit. */
const clients = new Map<string, Promise<SupabaseClient>>();
function clientFor(email: string): Promise<SupabaseClient> {
  const client = clients.get(email) ?? signIn(email, requireEnv("TEST_USER_PASSWORD"));
  clients.set(email, client);
  return client;
}

/** Reads user B's household as user B, which also proves the row exists. */
async function householdB(): Promise<{ id: string; user_id: string }> {
  const client = await clientFor(USER_B);
  const { data } = await client.from("households").select("id, user_id").single().throwOnError();
  return data;
}

describe("each user can read their own household", () => {
  const expected: { email: string; household: Household }[] = [
    {
      email: USER_A,
      household: {
        name: "Household A",
        filingStatus: "marriedFilingJointly",
        salaryCents: 380_000_00,
        vests: [{ vestDate: "2026-03-15", valueCents: 120_000_00 }],
      },
    },
    {
      email: USER_B,
      household: {
        name: "Household B",
        filingStatus: "marriedFilingJointly",
        salaryCents: 80_000_00,
        vests: [{ vestDate: "2026-03-15", valueCents: 20_000_00 }],
      },
    },
    {
      email: USER_C,
      household: {
        name: "Household C",
        filingStatus: "single",
        salaryCents: 200_000_00,
        vests: [{ vestDate: "2026-03-15", valueCents: 50_000_00 }],
      },
    },
  ];

  it.each(expected)("$email", async ({ email, household }) => {
    expect(await getHousehold(await clientFor(email))).toEqual(household);
  });
});

// These skip getHousehold and query the tables directly, as an attacker would.
// They prove the database blocks access, not just our own code.
describe("user A can't reach household B", () => {
  it("sees one household and one vest when asking for everything", async () => {
    const client = await clientFor(USER_A);
    const households = await client.from("households").select("name").throwOnError();
    const vests = await client.from("vests").select("value_cents").throwOnError();

    expect(households.data).toEqual([{ name: "Household A" }]);
    expect(vests.data).toEqual([{ value_cents: 120_000_00 }]);
  });

  it("gets nothing when asking for B's household by ID", async () => {
    const target = await householdB();
    const client = await clientFor(USER_A);
    const { data } = await client.from("households").select().eq("id", target.id).throwOnError();

    expect(data).toEqual([]);
  });

  it("gets nothing when asking for B's household by user ID", async () => {
    const target = await householdB();
    const client = await clientFor(USER_A);
    const { data } = await client
      .from("households")
      .select()
      .eq("user_id", target.user_id)
      .throwOnError();

    expect(data).toEqual([]);
  });

  it("gets nothing when asking for B's vests", async () => {
    const target = await householdB();
    const client = await clientFor(USER_A);
    const { data } = await client
      .from("vests")
      .select()
      .eq("household_id", target.id)
      .throwOnError();

    expect(data).toEqual([]);
  });
});

describe("signed-in users can't change data, even their own", () => {
  it("can't add a vest", async () => {
    const client = await clientFor(USER_B);
    const { id } = await householdB();
    const { error } = await client
      .from("vests")
      .insert({ household_id: id, vest_date: "2026-06-15", value_cents: 100 });

    expect(error?.code).toBe(PERMISSION_DENIED);
  });

  it("can't change a salary", async () => {
    const client = await clientFor(USER_B);
    const { id } = await householdB();
    const { error } = await client.from("households").update({ salary_cents: 1 }).eq("id", id);

    expect(error?.code).toBe(PERMISSION_DENIED);
  });

  it("can't delete a household", async () => {
    const client = await clientFor(USER_B);
    const { id } = await householdB();
    const { error } = await client.from("households").delete().eq("id", id);

    expect(error?.code).toBe(PERMISSION_DENIED);
  });
});

describe("people who aren't signed in", () => {
  it.each(["households", "vests"])("can't read %s", async (table) => {
    const client = createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_PUBLISHABLE_KEY"));
    const { error } = await client.from(table).select();

    expect(error?.code).toBe(PERMISSION_DENIED);
  });

  it("can't sign in with the wrong password", async () => {
    await expect(signIn(USER_A, "not-the-password")).rejects.toThrow(/sign-in failed/i);
  });
});
