import { useState, type FormEvent } from "react";
import type { AnswerReply } from "../../src/shared/explanation.ts";
import { Answer } from "./Answer.tsx";
import { askServer } from "./callServer.ts";

interface Exchange {
  question: string;
  reply?: AnswerReply;
  error?: string;
}

const EXAMPLES = [
  "Will I owe extra tax on my March vest?",
  "Why isn't 22% withholding always enough?",
  "How much was withheld from my vest?",
];

export function Chat() {
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [draft, setDraft] = useState("");

  // The last question has no reply or error until the server replies.
  const last = exchanges.at(-1);
  const isWaiting = last !== undefined && !last.reply && !last.error;

  async function ask(question: string) {
    setDraft("");
    setExchanges((previous) => [...previous, { question }]);

    let result: Exchange;
    try {
      result = { question, reply: await askServer(question) };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Something went wrong.";
      result = { question, error: message };
    }
    // Replace the waiting entry with the finished one.
    setExchanges((previous) => [...previous.slice(0, -1), result]);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const question = draft.trim();
    if (question && !isWaiting) ask(question);
  }

  return (
    <section className="chat">
      {exchanges.length === 0 && (
        <div className="examples">
          <h2>Ask about your vest</h2>
          {EXAMPLES.map((example) => (
            <button key={example} type="button" onClick={() => ask(example)}>
              {example}
            </button>
          ))}
        </div>
      )}

      <div aria-live="polite">
        {exchanges.map((exchange, index) => (
          <article key={index} className="exchange">
            <h2>{exchange.question}</h2>
            {exchange.reply && <Answer reply={exchange.reply} />}
            {exchange.error && <p className="error">{exchange.error}</p>}
            {!exchange.reply && !exchange.error && (
              <p className="waiting">Looking up your vest and running the numbers…</p>
            )}
          </article>
        ))}
      </div>

      <form className="ask" onSubmit={handleSubmit}>
        <label htmlFor="question">Your question</label>
        <div className="ask-row">
          <input
            id="question"
            type="text"
            maxLength={500}
            autoComplete="off"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <button type="submit" disabled={isWaiting || !draft.trim()}>
            Ask
          </button>
        </div>
        <p className="hint">Each question is answered on its own, so include the details.</p>
      </form>
    </section>
  );
}
