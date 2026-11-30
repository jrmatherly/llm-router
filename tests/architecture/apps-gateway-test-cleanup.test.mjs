import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

// Linux hands a closed port out again, and a listed address cannot be added twice.
const leaks = (source) => source.includes("addAppsGateway(") && source.includes(".listen(0") && !source.includes("removeAppsGateway(");

test("a test that lists a gateway at a port the system chose also removes it", () => {
  const files = readdirSync(path.join(process.cwd(), "packages"))
    .filter((name) => existsSync(path.join(process.cwd(), "packages", name, "test")))
    .flatMap((name) => readdirSync(path.join(process.cwd(), "packages", name, "test"), { recursive: true }).map((file) => path.join("packages", name, "test", file)))
    .filter((file) => /\.test\.(mjs|ts|tsx)$/.test(file));
  assert.ok(files.length > 100);
  assert.deepEqual(files.filter((file) => leaks(readFileSync(path.join(process.cwd(), file), "utf8"))), [], "remove the gateway when the test ends: t.after(() => removeAppsGateway(id))");
});

test("the rule reports a helper that lists a gateway and leaves it", () => {
  const leaking = 'server.listen(0, "127.0.0.1", resolve);\nawait addAppsGateway({ name: "Team", url });';
  assert.equal(leaks(leaking), true);
  assert.equal(leaks(`${leaking}\nt.after(() => removeAppsGateway(id));`), false);
});
