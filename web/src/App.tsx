import type { Session } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { Chat } from "./Chat.tsx";
import { History } from "./History.tsx";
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
        {/* A new key gives each user a fresh start, so answers never carry over. */}
        {session && <SignedIn key={session.user.id} />}
      </main>

      <footer className="footer">
        <strong>Educational demo, not tax advice.</strong> All households are made up. Covers 2026
        federal income tax only.
      </footer>
    </div>
  );
}

/** What a signed-in user sees: the chat, or their history. */
function SignedIn() {
  const [view, setView] = useState<"ask" | "history">("ask");

  return (
    <>
      <nav className="tabs" aria-label="Pages">
        <button type="button" aria-current={view === "ask" && "page"} onClick={() => setView("ask")}>
          Ask
        </button>
        <button
          type="button"
          aria-current={view === "history" && "page"}
          onClick={() => setView("history")}
        >
          History
        </button>
      </nav>

      {/* Hiding the chat instead of removing it keeps its answers on the page. */}
      <div hidden={view !== "ask"}>
        <Chat />
      </div>
      {view === "history" && <History />}
    </>
  );
}
