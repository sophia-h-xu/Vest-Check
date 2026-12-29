import { useId, useState } from "react";
import type { AnswerReply, Explanation } from "../../src/shared/explanation.ts";
import { splitAnswer } from "./splitAnswer.ts";

/** Shows an answer. Clicking a dollar amount shows where it came from. */
export function Answer({ reply }: { reply: AnswerReply }) {
  const [openAmount, setOpenAmount] = useState<string | null>(null);
  const panelId = useId(); // A unique ID, because several answers can be on the page.

  const canExplain = (amount: string | null) =>
    reply.explanations.some((explanation) => explanation.amount === amount);

  const parts = splitAnswer(reply.answer);
  // One amount can mean two things, such as a vest that falls in a single bracket.
  const open = reply.explanations.filter((explanation) => explanation.amount === openAmount);

  return (
    <div className="answer">
      <p className="answer-text">
        {parts.map(({ text, amount }, index) => {
          if (!canExplain(amount)) {
            // Skip punctuation that was already shown with the amount before it.
            const shown = canExplain(parts[index - 1]?.amount ?? null) ? punctuation(text) : "";
            return text.slice(shown.length);
          }
          return (
            <span key={index} className="keep-together">
              <button
                type="button"
                className="amount"
                aria-expanded={amount === openAmount}
                aria-controls={panelId}
                onClick={() => setOpenAmount(amount === openAmount ? null : amount)}
              >
                {text}
              </button>
              {punctuation(parts[index + 1]?.text ?? "")}
            </span>
          );
        })}
      </p>

      {openAmount === null && parts.some((part) => canExplain(part.amount)) && (
        <p className="amount-hint">Select a number to see where it comes from.</p>
      )}

      <div id={panelId}>
        {open.length > 0 && (
          <div className="explanations">
            {open.map((explanation) => (
              <ExplanationDetails key={explanation.label} explanation={explanation} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** Gets the punctuation at the start of some text, such as the "." in ". This". */
function punctuation(text: string): string {
  return text.match(/^[.,;:!?)]+/)?.[0] ?? "";
}

function ExplanationDetails({ explanation }: { explanation: Explanation }) {
  const { amount, label, inputs, formula, sources } = explanation;
  return (
    <section className="explanation">
      <h3>
        {label}: {amount}
      </h3>
      {inputs.length > 0 && (
        <dl className="inputs">
          {inputs.map((input) => (
            <div key={input.label}>
              <dt>{input.label}</dt>
              <dd>{input.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {formula && <p className="formula">{formula}</p>}
      <p className="sources">
        Source:{" "}
        {sources.map(({ title, url }, index) => (
          <span key={title}>
            {index > 0 && "; "}
            {url ? (
              <a href={url} target="_blank" rel="noreferrer">
                {title}
              </a>
            ) : (
              title
            )}
          </span>
        ))}
      </p>
    </section>
  );
}
