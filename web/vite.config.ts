import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],

  // Vite copies matching settings from .env into the page, where anyone can read
  // them. List only public ones. Never shorten these to "SUPABASE_", because that
  // would also match the secret key.
  envDir: "..",
  envPrefix: ["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY"],

  // "npm run dev:web" passes questions on to "npm run server".
  server: { proxy: { "/api": "http://127.0.0.1:3000" } },
});
