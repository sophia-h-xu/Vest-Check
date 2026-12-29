import { expect, it } from "vitest";
import { splitAnswer } from "../web/src/splitAnswer.ts";

it("separates dollar amounts from the text around them", () => {
  expect(splitAnswer("You owe $7,540.00 more.")).toEqual([
    { text: "You owe ", amount: null },
    { text: "$7,540.00", amount: "$7,540.00" },
    { text: " more.", amount: null },
  ]);
});

it("matches amounts written without cents", () => {
  expect(splitAnswer("The tax is $33,940.")).toEqual([
    { text: "The tax is ", amount: null },
    { text: "$33,940", amount: "$33,940.00" },
    { text: ".", amount: null },
  ]);
});

it("handles amounts next to each other and at both ends", () => {
  const parts = splitAnswer("$1.00, $2.00");
  expect(parts.map((part) => part.text)).toEqual(["$1.00", ", ", "$2.00"]);
});

it("leaves an answer with no amounts in one piece", () => {
  const answer = "I can only see 22% of nothing on March 15, 2026.";
  expect(splitAnswer(answer)).toEqual([{ text: answer, amount: null }]);
});
