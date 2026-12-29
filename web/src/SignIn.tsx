import { useState, type FormEvent } from "react";
import { supabase } from "./supabase.ts";

export function SignIn() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSending, setIsSending] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault(); // Stop the browser from reloading the page.
    setError("");
    setIsSending(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setIsSending(false);
    // On success there's nothing to do here: App notices the new session.
    if (error) {
      setError(
        error.code === "invalid_credentials"
          ? "That email and password don't match. Please try again."
          : "Couldn't sign in right now. Please try again.",
      );
    }
  }

  return (
    <section className="sign-in">
      <h2>Was enough tax withheld when your stock vested?</h2>
      <p>
        Employers often withhold a flat 22%, but many people owe more. Sign in with a demo account
        to check.
      </p>
      <form onSubmit={handleSubmit}>
        <label>
          Email
          <input
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <label>
          Password
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" disabled={isSending}>
          {isSending ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </section>
  );
}
