// Tests the web server with a fake database and a fake agent, so nothing is billed.
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/server/app.ts";
import type { AnswerReply } from "../src/shared/explanation.ts";
import type { HistoryEntry } from "../src/shared/history.ts";

const CLIENT_A = { name: "acts as user A" } as unknown as SupabaseClient;

/** What the agent sends back, shortened. */
const REPLY: AnswerReply = {
  answer: "You owe $7,540.00 more.",
  explanations: [
    { amount: "$7,540.00", label: "Extra tax", inputs: [], formula: null, sources: [] },
  ],
};

const clientForToken = vi.fn(async (token: string) => (token === "token-a" ? CLIENT_A : null));
const askQuestion = vi.fn(async (_client: SupabaseClient, _question: string) => REPLY);

/** One saved question, shortened. */
const ENTRY: HistoryEntry = {
  id: "1",
  createdAt: "2026-12-29T21:30:00+00:00",
  question: "Will I owe extra tax on my March vest?",
  toolCalls: [],
  outcome: "shown",
  answer: REPLY.answer,
  unverifiedAmounts: [],
};
const readHistory = vi.fn(async (_client: SupabaseClient) => [ENTRY]);

let server: Server;

beforeEach(async () => {
  vi.clearAllMocks();
  const app = createApp({ clientForToken, askQuestion, readHistory });
  // Port 0 means "any free port".
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", () => resolve());
  });
});

afterEach(() => {
  server.close();
});

async function post(body: unknown, authorization?: string) {
  const { port } = server.address() as AddressInfo;
  const response = await fetch(`http://127.0.0.1:${port}/api/ask`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(authorization ? { Authorization: authorization } : {}),
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json().catch(() => null) };
}

async function getHistory(authorization?: string, search = "") {
  const { port } = server.address() as AddressInfo;
  const response = await fetch(`http://127.0.0.1:${port}/api/history${search}`, {
    headers: authorization ? { Authorization: authorization } : {},
  });
  return {
    status: response.status,
    cacheControl: response.headers.get("cache-control"),
    body: await response.json().catch(() => null),
  };
}

const QUESTION = { question: "Will I owe extra tax on my March vest?" };

describe("a signed-in user", () => {
  it("gets an answer from an agent acting as them", async () => {
    const response = await post(QUESTION, "Bearer token-a");

    expect(response).toEqual({ status: 200, body: REPLY });
    expect(askQuestion).toHaveBeenCalledExactlyOnceWith(CLIENT_A, QUESTION.question);
  });
});

describe("someone who isn't signed in", () => {
  it.each([
    ["no token", undefined],
    ["an invalid token", "Bearer made-up"],
    ["an empty token", "Bearer "],
    ["the wrong kind of sign-in", "Basic token-a"],
  ])("is turned away with %s, and the agent never runs", async (_name, authorization) => {
    const response = await post(QUESTION, authorization);

    expect(response).toEqual({ status: 401, body: { error: "Please sign in." } });
    expect(askQuestion).not.toHaveBeenCalled();
  });
});

describe("bad requests are rejected before the agent runs", () => {
  it.each([
    ["no question", {}],
    ["a blank question", { question: "   " }],
    ["a question over 500 characters", { question: "a".repeat(501) }],
    ["a question that isn't text", { question: 42 }],
    ["a character the audit log can't store", { question: "Hi\u0000" }],
    ["half an emoji", { question: "Hi \ud83d" }],
    ["an extra user ID", { ...QUESTION, userId: "someone-else" }],
  ])("%s", async (_name, body) => {
    const response = await post(body, "Bearer token-a");

    expect(response).toEqual({
      status: 400,
      body: { error: "Send one question of 1 to 500 characters." },
    });
    expect(askQuestion).not.toHaveBeenCalled();
  });

  it("text that isn't valid JSON", async () => {
    const response = await post("{not json", "Bearer token-a");

    expect(response).toEqual({ status: 400, body: { error: "That request couldn't be read." } });
    expect(askQuestion).not.toHaveBeenCalled();
  });
});

describe("when something breaks", () => {
  it("logs the details but doesn't show them to the user", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    askQuestion.mockRejectedValueOnce(new Error("secret internal detail"));

    const response = await post(QUESTION, "Bearer token-a");

    expect(response).toEqual({
      status: 500,
      body: { error: "Something went wrong. Please try again." },
    });
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });
});

describe("history", () => {
  // "no-store" stops the browser from keeping a copy for the next person to use it.
  it("gives signed-in users their own entries, and asks browsers not to keep a copy", async () => {
    const response = await getHistory("Bearer token-a");

    expect(response).toEqual({ status: 200, cacheControl: "no-store", body: { entries: [ENTRY] } });
    expect(readHistory).toHaveBeenCalledExactlyOnceWith(CLIENT_A);
  });

  it("ignores a user ID in the address", async () => {
    await getHistory("Bearer token-a", "?userId=someone-else");

    expect(readHistory).toHaveBeenCalledExactlyOnceWith(CLIENT_A);
  });

  it.each([undefined, "Bearer made-up"])("turns away someone with the token %s", async (authorization) => {
    const response = await getHistory(authorization);

    expect(response).toMatchObject({ status: 401, body: { error: "Please sign in." } });
    expect(readHistory).not.toHaveBeenCalled();
  });
});
