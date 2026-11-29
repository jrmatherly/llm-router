import assert from "node:assert/strict";
import test from "node:test";
import { IPC_CHANNELS } from "@llmr/core/contracts/ipc-channels.ts";

test("no two IPC channels share a name, since the main process registers one handler per name", () => {
  const names = Object.values(IPC_CHANNELS);
  assert.ok(names.length > 50);
  assert.deepEqual(names.filter((name, index) => names.indexOf(name) !== index), []);
});
