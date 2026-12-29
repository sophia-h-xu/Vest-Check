// Tests the web server with a fake database and a fake agent, so nothing is billed.
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/server/app.ts";

const CLIENT_A = { name: "acts as user A" } as unknown as SupabaseClient;

const clientForToken = vi.fn(async (token: string) => (token === "token-a" ? CLIENT_A : null));
const askQuestion = vi.fn(async (_client: SupabaseClient, _question: string) => "You owe $7,540.00 more.");

let server: Server;

beforeEach(async () => {
  vi.clearAllMocks();
  const app = createApp({ clientForToken, askQuestion });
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

const QUESTION = { question: "Will I owe extra tax on my March vest?" };

describe("a signed-in user", () => {
  it("gets an answer from an agent acting as them", async () => {
    const response = await post(QUESTION, "Bearer token-a");

    expect(response).toEqual({ status: 200, body: { answer: "You owe $7,540.00 more." } });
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
