import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import { gatewayNodeProbeScriptForTest } from "@llmr/core/gateway/core-runtime/supervisor.ts";

test("the gateway Node probe refuses a Node below 24 before it loads the module", () => {
  for (const version of ["22.23.5", "23.11.0"]) {
    const probe = runProbe(version);
    assert.deepEqual(probe.exitCodes, [1], version);
    assert.deepEqual(probe.required, [], version);
  }
});

test("the gateway Node probe loads the module on Node 24 and later", () => {
  for (const version of ["24.0.0", "26.13.1"]) {
    const probe = runProbe(version);
    assert.deepEqual(probe.exitCodes, [], version);
    assert.deepEqual(probe.required, ["module-path"], version);
  }
});

test("the gateway Node probe's floor is the engines floor, and the test's own Node passes it", () => {
  const script = gatewayNodeProbeScriptForTest();
  const rootPackage = JSON.parse(readFileSync(path.join(process.cwd(), "package.json"), "utf8"));
  assert.equal(rootPackage.engines.node, ">=24");
  assert.ok(script.includes("< 24"), script);

  const modulePath = createRequire(path.join(process.cwd(), "packages", "core", "package.json")).resolve("better-sqlite3");
  const result = spawnSync(process.execPath, ["-e", script, modulePath], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
});

function runProbe(version) {
  const exitCodes = [];
  const required = [];
  const process = {
    argv: ["node", "module-path"],
    exit: (code) => {
      exitCodes.push(code);
      throw new Error("exit");
    },
    versions: { node: version }
  };
  const require = (name) => {
    required.push(name);
  };
  try {
    vm.runInNewContext(gatewayNodeProbeScriptForTest(), { process, require });
  } catch (error) {
    if (error.message !== "exit") throw error;
  }
  return { exitCodes, required };
}
