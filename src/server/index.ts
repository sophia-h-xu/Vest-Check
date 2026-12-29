// Starts the web server. Run it with: npm run server
import path from "node:path";
import express from "express";
import { askQuestion } from "../agent/askQuestion.ts";
import { clientForToken } from "../db/clientForToken.ts";
import { requireEnv } from "../db/requireEnv.ts";
import { createApp } from "./app.ts";

const PORT = 3000;

// Stop now if a setting is missing, not when the first question arrives.
["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "ANTHROPIC_API_KEY"].forEach(requireEnv);

const app = createApp({
  clientForToken,
  askQuestion: async (client, question) => (await askQuestion(client, question)).answer,
});

// Also send the web page, which "npm run build" puts in web/dist.
app.use(express.static(path.join(import.meta.dirname, "../../web/dist")));

// 127.0.0.1 accepts connections only from this computer. On AWS, Caddy receives
// visitors over HTTPS and passes them here.
app.listen(PORT, "127.0.0.1", (error) => {
  if (error) throw error;
  console.log(`Vest Check is running at http://127.0.0.1:${PORT}`);
});
