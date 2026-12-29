// These tests use the real Supabase project. Run them with: npm run test:db
// Log rows can't be deleted, so each run leaves one row in user C's history.
import { createClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import { readHistory, saveAuditEntry, type AuditEntry } from "../../src/db/auditLog.ts";
import { requireEnv } from "../../src/db/requireEnv.ts";
import { signIn } from "../../src/db/signIn.ts";

const PERMISSION_DENIED = "42501";
const ENTRY: AuditEntry = {
  question: `Automated test ${new Date().toISOString()}`,
  toolCalls: [{ name: "getHousehold", input: {}, result: { salary: "$200,000.00" } }],
  outcome: "blocked",
  answer: "A safe message.",
  draft: "A draft that users shouldn't see.",
  unverifiedAmounts: ["$1.00"],
  error: null,
};
/** The same row as ENTRY, using the database's column names. */
const ROW = { question: "Fake", tool_calls: [], outcome: "shown", answer: "Fake" };

const password = requireEnv("TEST_USER_PASSWORD");
const [clientA, clientC] = await Promise.all([
  signIn("user-a@example.com", password),
  signIn("user-c@example.com", password),
]);
const userIdOf = async (client: typeof clientA) => (await client.auth.getUser()).data.user?.id;

beforeAll(async () => {
  await saveAuditEntry(clientC, ENTRY);
});

describe("reading", () => {
  it("shows users their own entries, with the user and time filled in", async () => {
    const { data } = await clientC
      .from("audit_log")
      .select("user_id, created_at, question, tool_calls, outcome, answer, unverified_amounts")
      .eq("question", ENTRY.question)
      .single()
      .throwOnError();

    expect(data).toEqual({
      user_id: await userIdOf(clientC),
      created_at: expect.any(String),
      question: ENTRY.question,
      tool_calls: ENTRY.toolCalls,
      outcome: "blocked",
      answer: "A safe message.",
      unverified_amounts: ["$1.00"],
    });
  });

  it("lists a user's history, newest first", async () => {
    const history = await readHistory(clientC);
    const times = history.map((entry) => Date.parse(entry.createdAt));

    expect(times).toEqual(times.toSorted((a, b) => b - a));
    expect(history.find((entry) => entry.question === ENTRY.question)).toEqual({
      id: expect.any(String),
      createdAt: expect.any(String),
      question: ENTRY.question,
      toolCalls: ENTRY.toolCalls,
      outcome: "blocked",
      answer: "A safe message.",
      unverifiedAmounts: ["$1.00"],
    });
  });

  it("never shows users someone else's entries", async () => {
    const { data } = await clientA
      .from("audit_log")
      .select("id")
      .eq("question", ENTRY.question)
      .throwOnError();

    expect(data).toEqual([]);
  });

  it.each(["draft", "error"])("hides the %s column", async (column) => {
    const { error } = await clientC.from("audit_log").select(column);

    expect(error?.code).toBe(PERMISSION_DENIED);
  });
});

describe("faking or changing the log", () => {
  it("can't add an entry for someone else", async () => {
    const { error } = await clientA
      .from("audit_log")
      .insert({ ...ROW, user_id: await userIdOf(clientC) });

    expect(error?.code).toBe(PERMISSION_DENIED);
  });

  it("can't choose the time", async () => {
    const { error } = await clientA.from("audit_log").insert({ ...ROW, created_at: "2020-01-01" });

    expect(error?.code).toBe(PERMISSION_DENIED);
  });

  it("can't change an entry", async () => {
    const { error } = await clientC
      .from("audit_log")
      .update({ answer: "Changed" })
      .eq("question", ENTRY.question);

    expect(error?.code).toBe(PERMISSION_DENIED);
  });

  it("can't delete an entry", async () => {
    const { error } = await clientC.from("audit_log").delete().eq("question", ENTRY.question);

    expect(error?.code).toBe(PERMISSION_DENIED);
  });

  it("can't use the log when signed out", async () => {
    const client = createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_PUBLISHABLE_KEY"));
    const read = await client.from("audit_log").select("id");
    const write = await client.from("audit_log").insert(ROW);

    expect([read.error?.code, write.error?.code]).toEqual([PERMISSION_DENIED, PERMISSION_DENIED]);
  });
});
