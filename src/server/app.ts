import type { SupabaseClient } from "@supabase/supabase-js";
import express, { type ErrorRequestHandler, type Request, type Response } from "express";
import { z } from "zod";
import type { AnswerReply } from "../shared/explanation.ts";
import type { HistoryEntry } from "../shared/history.ts";

/** What the server needs from the rest of the app. Tests pass in fakes. */
export interface AppServices {
  /** Checks a sign-in token. Returns a client acting as that user, or null if it's invalid. */
  clientForToken: (token: string) => Promise<SupabaseClient | null>;
  /** Asks the agent a question on behalf of the client's user. */
  askQuestion: (client: SupabaseClient, question: string) => Promise<AnswerReply>;
  /** Reads the client's user's own past questions, newest first. */
  readHistory: (client: SupabaseClient) => Promise<HistoryEntry[]>;
}

// "strict" rejects anything extra, such as a user ID.
const requestSchema = z.strictObject({
  question: z
    .string()
    .trim()
    .min(1)
    .max(500)
    // Postgres can't store empty characters or broken emoji, so they couldn't be logged.
    .refine((text) => !/[\0\p{Surrogate}]/u.test(text)),
});

export function createApp({ clientForToken, askQuestion, readHistory }: AppServices): express.Express {
  const app = express();
  app.disable("x-powered-by"); // Don't advertise which server software this is.
  app.use(express.json({ limit: "10kb" }));

  /**
   * Works out who is asking, using only the sign-in token and never anything
   * else in the request. If they aren't signed in, it replies and returns null.
   */
  async function requireUser(request: Request, response: Response): Promise<SupabaseClient | null> {
    const token = readToken(request.headers.authorization);
    const client = token ? await clientForToken(token) : null;
    if (!client) response.status(401).json({ error: "Please sign in." });
    return client;
  }

  app.post("/api/ask", async (request, response) => {
    const client = await requireUser(request, response);
    if (!client) return;

    const parsed = requestSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: "Send one question of 1 to 500 characters." });
      return;
    }

    // Send only these two. The draft and check results stay on the server.
    const { answer, explanations } = await askQuestion(client, parsed.data.question);
    response.json({ answer, explanations });
  });

  app.get("/api/history", async (request, response) => {
    const client = await requireUser(request, response);
    if (!client) return;

    // Stop the browser from keeping a copy that the next person could open.
    response.set("Cache-Control", "no-store");
    response.json({ entries: await readHistory(client) });
  });

  app.use(handleError);
  return app;
}

/** Gets the token from a header that looks like "Bearer <token>". */
function readToken(header: string | undefined): string | null {
  return header?.match(/^Bearer (\S+)$/)?.[1] ?? null;
}

// Express treats a function with four parameters as the error handler, so
// "_next" has to stay even though it isn't used.
const handleError: ErrorRequestHandler = (error, _request, response, _next) => {
  // Express marks requests it can't read, such as broken JSON, with a 4xx status.
  if (error.status >= 400 && error.status < 500) {
    response.status(error.status).json({ error: "That request couldn't be read." });
    return;
  }

  // Keep the details in the server's log, not in the browser.
  console.error(error);
  response.status(500).json({ error: "Something went wrong. Please try again." });
};
