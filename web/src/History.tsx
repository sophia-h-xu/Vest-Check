import { useEffect, useState } from "react";
import type { HistoryEntry, Outcome } from "../../src/shared/history.ts";
import { fetchHistory } from "./callServer.ts";

const OUTCOMES: Record<Outcome, string> = {
  shown: "Passed the number check",
  blocked: "Blocked by the number check",
  error: "Something went wrong",
};

const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" });

/** The audit page: the user's own questions, and how each one was answered. */
export function History() {
  const [entries, setEntries] = useState<HistoryEntry[] | null>(null);
  const [error, setError] = useState("");

  // The empty list at the end means "run this once, when the page opens".
  useEffect(() => {
    fetchHistory().then(setEntries, (problem: Error) => setError(problem.message));
  }, []);

  return (
    <section>
      <h2 className="page-title">Your history</h2>
      <p className="page-intro">
        Your latest 50 questions, with the data the AI used and the result of the number check.
      </p>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!entries && !error && <p className="waiting">Loading your history…</p>}
      {entries?.length === 0 && <p>You haven't asked anything yet.</p>}
      {entries?.map((entry) => <Entry key={entry.id} entry={entry} />)}
    </section>
  );
}

function Entry({ entry }: { entry: HistoryEntry }) {
  const { createdAt, question, outcome, answer, unverifiedAmounts, toolCalls } = entry;
  return (
    <article className="entry">
      <h3>{question}</h3>
      <p className="entry-status">
        <span className={`outcome ${outcome}`}>{OUTCOMES[outcome]}</span>
        <time dateTime={createdAt}>{dateFormat.format(new Date(createdAt))}</time>
      </p>
      {answer && <p className="answer-text">{answer}</p>}
      {unverifiedAmounts.length > 0 && (
        <p className="unverified">Not in the calculator's results: {unverifiedAmounts.join(", ")}</p>
      )}

      {toolCalls.length === 0 ? (
        <p className="hint">The AI didn't look anything up.</p>
      ) : (
        <details>
          <summary>What the AI looked up ({toolCalls.length})</summary>
          {toolCalls.map(({ name, input, result }, index) => (
            <div key={index} className="tool-call">
              <h4>
                {index + 1}. {name}
              </h4>
              <pre>{`Input: ${JSON.stringify(input, null, 2)}\nResult: ${JSON.stringify(result, null, 2)}`}</pre>
            </div>
          ))}
        </details>
      )}
    </article>
  );
}
