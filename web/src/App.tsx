import type { Session } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { Chat } from "./Chat.tsx";
import { SignIn } from "./SignIn.tsx";
import { supabase } from "./supabase.ts";

export function App() {
  // undefined = still checking, null = signed out
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  // Supabase calls this once at the start, then on every sign-in and sign-out.
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return (
    <div className="page">
      <header className="header">
        <h1>Vest Check</h1>
        {session && (
          <div className="account">
            <span>{session.user.email}</span>
            <button type="button" className="link" onClick={() => supabase.auth.signOut()}>
              Sign out
            </button>
          </div>
        )}
      </header>

      <main>
        {session === null && <SignIn />}
        {/* A new key gives each user a fresh chat, so answers never carry over. */}
        {session && <Chat key={session.user.id} />}
      </main>

      <footer className="footer">
        <strong>Educational demo, not tax advice.</strong> All households are made up. Covers 2026
        federal income tax only.
      </footer>
    </div>
  );
}
