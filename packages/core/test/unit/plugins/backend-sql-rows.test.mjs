import assert from "node:assert/strict";
import test from "node:test";
import { sqlCanReturnRows } from "@llmr/core/plugins/backend-service.ts";

test("a plugin's SQL with many unclosed comment pieces is read in linear time", () => {
  const started = performance.now();
  assert.equal(sqlCanReturnRows(`/*${"*//*".repeat(20_000)}`), false);
  assert.ok(performance.now() - started < 1_000, `took ${performance.now() - started} ms`);
});

test("leading comments still let a plugin's query return rows", () => {
  assert.equal(sqlCanReturnRows("/* note */ select 1"), true);
  assert.equal(sqlCanReturnRows("/* a * b / c */\n-- why\nwith x as (select 1) select * from x"), true);
  assert.equal(sqlCanReturnRows("/**/pragma user_version"), true);
  assert.equal(sqlCanReturnRows("/* select */ insert into t values (1)"), false);
});
