import assert from "node:assert/strict";
import test from "node:test";
import { backgroundTestModeEnabled } from "@llmr/electron/main/background-test-mode.ts";

test("background test mode is on only for an unpackaged app with the switch set", () => {
  assert.equal(backgroundTestModeEnabled(false, { LLMR_INTERNAL_BACKGROUND_TEST: "1" }), true);
  assert.equal(backgroundTestModeEnabled(true, { LLMR_INTERNAL_BACKGROUND_TEST: "1" }), false);
  assert.equal(backgroundTestModeEnabled(false, {}), false);
});
