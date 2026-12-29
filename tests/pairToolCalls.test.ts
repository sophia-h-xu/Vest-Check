import { expect, it } from "vitest";
import { pairToolCalls } from "../src/agent/runAgent.ts";

const call = (toolCallId: string) => ({ toolCallId, toolName: "getHousehold", args: {} });

it("matches each call with its result, whatever the order", () => {
  const results = [
    { toolCallId: "2", result: "second" },
    { toolCallId: "1", result: "first" },
  ];
  expect(pairToolCalls([call("1"), call("2")], results)).toEqual([
    { name: "getHousehold", input: {}, result: "first" },
    { name: "getHousehold", input: {}, result: "second" },
  ]);
});

// Mastra leaves out the result when a tool crashes. The log must still show the call.
it("keeps a call that has no result", () => {
  expect(pairToolCalls([call("1")], [])).toEqual([
    { name: "getHousehold", input: {}, result: { error: "This tool call failed." } },
  ]);
});
