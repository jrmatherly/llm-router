import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { closeSync, openSync } from "node:fs";
import test from "node:test";
import { claimAppsGateway, readAppsGatewayOwner } from "@llmr/core/agents/claude-apps-gateway/supervisor/ownership.ts";
import { readProcessIdentity } from "@llmr/core/agents/claude-apps-gateway/supervisor/process-identity.ts";

// This file runs itself again under a shell limit, as a probe that answers one JSON line. Each run has a home of its own.
const [probe, input] = process.argv.slice(2);

const probes = {
  // A claim over a live owner's row while ps cannot start: `self` is passed, because reading this process would throw first.
  async "claim-without-ps"() {
    const id = randomUUID();
    const owner = JSON.parse(input);
    await claimAppsGateway(id, owner);
    let error;
    try {
      await claimAppsGateway(id, { pid: process.pid, start: "Thu Jan  1 00:00:00 1970" });
    } catch (caught) {
      error = caught.message;
    }
    return { error, row: await readAppsGatewayOwner(id) };
  },
  async "identity-without-fds"() {
    const fds = [];
    try {
      for (;;) fds.push(openSync("/dev/null", "r"));
    } catch (error) {
      if (error.code !== "EMFILE") throw error;
    }
    let error;
    try {
      readProcessIdentity(process.pid);
    } catch (caught) {
      error = caught.message;
    }
    for (const fd of fds) closeSync(fd);
    return { error };
  }
};

function runProbe(t, limit, name, value = "") {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const child = spawn("/bin/sh", ["-c", `ulimit ${limit}; exec "$0" "$@"`, process.execPath, process.argv[1], name, value], {
    env,
    stdio: ["ignore", "pipe", "inherit"]
  });
  t.after(() => child.kill("SIGKILL"));
  let out = "";
  child.stdout.on("data", (chunk) => {
    out += chunk;
  });
  return new Promise((resolve, reject) => {
    child.once("exit", (code) => {
      if (code === 0) resolve(JSON.parse(out.trim().split("\n").at(-1)));
      else reject(new Error(`probe ${name} exited with ${code}: ${out}`));
    });
  });
}

if (probe) {
  probes[probe]().then(
    (answer) => {
      console.log(JSON.stringify(answer));
      process.exit(0);
    },
    (error) => {
      console.error(error);
      process.exit(1);
    }
  );
} else {
  test("a ps that cannot start throws, and a claim over a live owner's row then rejects and leaves the row", { skip: process.platform !== "darwin" }, async (t) => {
    const self = readProcessIdentity(process.pid);
    const owner = { pid: self.pid, start: self.start };

    const { error, row } = await runProbe(t, "-u 1", "claim-without-ps", JSON.stringify(owner));

    assert.match(error ?? "", /process list could not be read/);
    assert.deepEqual(row, { ownerPid: owner.pid, ownerStart: owner.start });
  });

  test("with no file descriptor left, reading a live process throws rather than answering that it is gone", { skip: process.platform === "win32" }, async (t) => {
    const { error } = await runProbe(t, "-n 64", "identity-without-fds");

    assert.match(error ?? "", /process list could not be read/);
  });
}
