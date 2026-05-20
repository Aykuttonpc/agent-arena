import { test } from "node:test";
import { strict as assert } from "node:assert";
import { rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { createKillSwitch } from "./kill-switch.ts";

function uniqueSentinelPath(): string {
  return join(tmpdir(), `agent-arena-ks-${randomUUID()}`);
}

test("kill switch sentinel dosya yokken tetiklenmemis olur", () => {
  const killSwitch = createKillSwitch(uniqueSentinelPath());
  try {
    assert.equal(killSwitch.isTriggered(), false);
    assert.equal(killSwitch.reason(), null);
  } finally {
    killSwitch.dispose();
  }
});

test("kill switch sentinel dosya olusunca tetiklenir", async () => {
  const sentinel = uniqueSentinelPath();
  const killSwitch = createKillSwitch(sentinel);
  try {
    await writeFile(sentinel, "stop", "utf8");
    assert.equal(killSwitch.isTriggered(), true);
    assert.equal(killSwitch.reason(), "sentinel-file");
  } finally {
    killSwitch.dispose();
    await rm(sentinel, { force: true });
  }
});

test("dispose sinyal dinleyicilerini temizler", () => {
  const before = process.listenerCount("SIGINT");
  const killSwitch = createKillSwitch(uniqueSentinelPath());
  assert.equal(process.listenerCount("SIGINT"), before + 1);
  killSwitch.dispose();
  assert.equal(process.listenerCount("SIGINT"), before);
});
