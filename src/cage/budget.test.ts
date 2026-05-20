import { test } from "node:test";
import { strict as assert } from "node:assert";
import { setTimeout as delay } from "node:timers/promises";
import { createSessionBudget } from "./budget.ts";

test("createSessionBudget gecersiz maxTurns ile RangeError firlatir", () => {
  assert.throws(() => createSessionBudget(0, 1000), RangeError);
  assert.throws(() => createSessionBudget(-1, 1000), RangeError);
});

test("createSessionBudget gecersiz maxDurationMs ile RangeError firlatir", () => {
  assert.throws(() => createSessionBudget(5, 0), RangeError);
  assert.throws(() => createSessionBudget(5, -10), RangeError);
});

test("budget baslangicta tukenmis degildir", () => {
  const budget = createSessionBudget(3, 60000);
  assert.equal(budget.isExhausted(), false);
  assert.equal(budget.snapshot().turnsUsed, 0);
});

test("budget maxTurns kadar turdan sonra turn-limit ile tukenir", () => {
  const budget = createSessionBudget(3, 60000);
  budget.recordTurn();
  budget.recordTurn();
  assert.equal(budget.isExhausted(), false);
  budget.recordTurn();
  assert.equal(budget.isExhausted(), true);
  assert.equal(budget.snapshot().exhaustedBy, "turn-limit");
});

test("budget sure dolunca time-limit ile tukenir", async () => {
  const budget = createSessionBudget(1000, 20);
  await delay(60);
  assert.equal(budget.isExhausted(), true);
  assert.equal(budget.snapshot().exhaustedBy, "time-limit");
});
