import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("the pinned gateway bundle hands the patched fetch no Request and no FormData", () => {
  const bundle = readFileSync("node_modules/@the-next-ai/ai-gateway/dist/index.js", "utf8");
  assert.equal(bundle.includes("new Request("), false, "the fetch preload's fetch cannot parse a global Request");
  assert.equal(bundle.includes("FormData"), false, "the fetch preload's fetch sends a global FormData as text");
  assert.equal(bundle.match(/(?<![\w.$])(?:globalThis\.)?fetch\(/g)?.length, 8, "the count of fetch call sites changed: read each new one for a Request or FormData argument, then update this number");
});
