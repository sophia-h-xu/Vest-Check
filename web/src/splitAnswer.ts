export interface AnswerPart {
  text: string;
  /** Set if this part is a dollar amount, always with cents: "$33,940.00". */
  amount: string | null;
}

/** Splits an answer into dollar amounts and the text between them. */
export function splitAnswer(answer: string): AnswerPart[] {
  // The brackets make split() keep the amounts, which land at odd positions.
  return answer
    .split(/(\$\d+(?:,\d{3})*(?:\.\d{2})?)/)
    .map((text, index) => {
      if (index % 2 === 0) return { text, amount: null };
      return { text, amount: text.includes(".") ? text : `${text}.00` };
    })
    .filter((part) => part.text !== "");
}
