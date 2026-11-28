import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import { gatewayNodeProbeForTest, gatewayNodeProbeScriptForTest } from "@llmr/core/gateway/core-runtime/supervisor.ts";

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

test("the gateway Node probe turns down a candidate that reports a Node below 24, though it can load the module", { skip: process.platform === "win32" }, (t) => {
  const directory = mkdtempSync(path.join(tmpdir(), "llmr-node-probe-"));
  t.after(() => rmSync(directory, { force: true, recursive: true }));
  const modulePath = path.join(directory, "module.cjs");
  writeFileSync(modulePath, "");
  const nodeReporting = (version) => {
    const shim = path.join(directory, `shim-${version}.cjs`);
    writeFileSync(shim, `Object.defineProperty(process.versions, "node", { value: ${JSON.stringify(version)} });`);
    const command = path.join(directory, `node-${version}`);
    writeFileSync(command, `#!/bin/sh\nexec "${process.execPath}" --require "${shim}" "$@"\n`, { mode: 0o755 });
    return command;
  };

  assert.equal(gatewayNodeProbeForTest(nodeReporting("22.23.5"), modulePath), false);
  assert.equal(gatewayNodeProbeForTest(nodeReporting("24.0.0"), modulePath), true);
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
