import assert from "node:assert/strict";
import test from "node:test";
import { appendArchiveFooterToResponse, extractArchiveAssistantText } from "@llmr/core/gateway/context-archive/protocol.ts";

const trimmed = (text) => extractArchiveAssistantText(text, "anthropic_messages");

function fastestOfThree(run) {
  let result;
  const fastestMs = Math.min(...[1, 2, 3].map(() => {
    const startedAt = performance.now();
    result = run();
    return performance.now() - startedAt;
  }));
  return { fastestMs, result };
}

test("a very long run of spaces and tabs inside a line is kept and line ends are trimmed", () => {
  const spaces = " \t".repeat(25_000);
  const { fastestMs, result } = fastestOfThree(() => trimmed(`kept  \n${spaces}tail\n`));
  assert.equal(result, `kept\n${spaces}tail`);
  assert.ok(fastestMs < 500, `fastest of three calls took ${Math.round(fastestMs)} ms`);
});

test("line ends are trimmed the same way for spaces, tabs and CRLF", () => {
  for (const [text, expected] of [
    ["a  \nb", "a\nb"],
    ["a\t \t\nb", "a\nb"],
    ["a \r\nb\t\r\n", "a\nb"],
    ["a\n   \nb", "a\n\nb"],
    ["  lead stays\n", "lead stays"],
    ["a b  c\n", "a b  c"],
    ["no newline at all   ", "no newline at all"]
  ]) {
    assert.equal(trimmed(text), expected, JSON.stringify(text));
  }
});

test("a footer added after the last event keeps a long run of spaces and tabs inside the stream", () => {
  const stream = `event: ping\ndata: {"type":"ping"}\n\n${" \t".repeat(25_000)}x \t\n`;
  const { fastestMs, result } = fastestOfThree(() =>
    appendArchiveFooterToResponse(Buffer.from(stream), "anthropic_messages", "text/event-stream", "footer").toString("utf8")
  );
  assert.equal(result, [
    stream.slice(0, -3),
    'event: content_block_start\ndata: {"content_block":{"text":"","type":"text"},"index":0,"type":"content_block_start"}',
    'event: content_block_delta\ndata: {"delta":{"text":"\\n\\nfooter","type":"text_delta"},"index":0,"type":"content_block_delta"}',
    'event: content_block_stop\ndata: {"index":0,"type":"content_block_stop"}',
    ""
  ].join("\n\n"));
  assert.ok(fastestMs < 500, `fastest of three calls took ${Math.round(fastestMs)} ms`);
});
