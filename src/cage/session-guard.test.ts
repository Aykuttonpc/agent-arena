import { test } from "node:test";
import { strict as assert } from "node:assert";
import { rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { createSessionGuard } from "./session-guard.ts";

function uniqueSentinelPath(): string {
  return join(tmpdir(), `agent-arena-guard-${randomUUID()}`);
}

test("guard maxTurns kadar turdan sonra turn-limit ile durdurur", () => {
  const guard = createSessionGuard({
    maxTurns: 3,
    maxDurationMs: 60000,
    killSwitchPath: uniqueSentinelPath(),
  });
  try {
    assert.equal(guard.beginTurn().shouldStop, false);
    assert.equal(guard.beginTurn().shouldStop, false);
    assert.equal(guard.beginTurn().shouldStop, false);
    const decision = guard.beginTurn();
    assert.equal(decision.shouldStop, true);
    assert.equal(decision.reason, "turn-limit");
  } finally {
    guard.dispose();
  }
});

test("guard kill switch dosyasi olusunca kill-switch ile durdurur", async () => {
  const sentinel = uniqueSentinelPath();
  const guard = createSessionGuard({
    maxTurns: 100,
    maxDurationMs: 60000,
    killSwitchPath: sentinel,
  });
  try {
    assert.equal(guard.check().shouldStop, false);
    await writeFile(sentinel, "stop", "utf8");
    const decision = guard.check();
    assert.equal(decision.shouldStop, true);
    assert.equal(decision.reason, "kill-switch");
  } finally {
    guard.dispose();
    await rm(sentinel, { force: true });
  }
});

test("dispose guard sinyal dinleyicilerini temizler", () => {
  const before = process.listenerCount("SIGTERM");
  const guard = createSessionGuard({
    maxTurns: 5,
    maxDurationMs: 60000,
    killSwitchPath: uniqueSentinelPath(),
  });
  assert.equal(process.listenerCount("SIGTERM"), before + 1);
  guard.dispose();
  assert.equal(process.listenerCount("SIGTERM"), before);
});
