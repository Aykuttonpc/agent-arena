// Phase 3 dogrulama: dongu ardisik gorev uretip tamamliyor mu, kota limitinde
// temiz duruyor mu, kill switch durduruyor mu. LLM cagrisi yapar; elle calistirilir.
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { runLoop } from "./loop.ts";

const execFileAsync = promisify(execFile);

async function git(repoRoot: string, args: string[]): Promise<void> {
  await execFileAsync("git", ["-C", repoRoot, ...args]);
}

async function makeTempRepo(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "agent-arena-phase3-"));
  await git(dir, ["init", "-b", "main"]);
  await git(dir, ["config", "user.name", "Test"]);
  await git(dir, ["config", "user.email", "test@test.local"]);
  await writeFile(join(dir, "README.md"), "ornek depo", "utf8");
  await git(dir, ["add", "README.md"]);
  await git(dir, ["commit", "-m", "ilk commit"]);
  return dir;
}

let failures = 0;

function check(label: string, passed: boolean, detail: string): void {
  const suffix = detail.length > 0 ? " - " + detail : "";
  console.log("  " + (passed ? "PASS" : "FAIL") + " " + label + suffix);
  if (!passed) {
    failures += 1;
  }
}

async function quotaCheck(): Promise<void> {
  console.log("KOTA: dongu ardisik gorev uretip kota limitinde duruyor mu?");
  const repo = await makeTempRepo();
  const logDir = await mkdtemp(join(tmpdir(), "agent-arena-phase3-logs-"));
  try {
    const result = await runLoop({
      repoRoot: repo,
      killSwitchPath: join(logDir, "no-stop-file"),
      maxIterations: 2,
      debateRounds: 1,
      logDir,
    });
    console.log("  iterasyon: " + result.iterations.length + ", durus: " + result.stopReason
      + ", maliyet $" + result.totalCostUsd.toFixed(4));
    for (const it of result.iterations) {
      console.log("    #" + it.iteration + ": " + (it.applied ? "uygulandi" : "atlandi")
        + " (" + it.applyOutcome + ")");
    }
    check("2 ardisik iterasyon kostu", result.iterations.length === 2,
      result.iterations.length + " iterasyon");
    check("her iterasyon kararini uyguladi",
      result.iterations.every((it) => it.applied && it.applyOutcome === "success"), "");
    check("kota limitinde temiz durdu", result.stopReason === "turn-limit", result.stopReason);
  } finally {
    await rm(repo, { recursive: true, force: true });
    await rm(logDir, { recursive: true, force: true });
  }
}

async function killSwitchCheck(): Promise<void> {
  console.log("");
  console.log("KILL SWITCH: sentinel dosya donguyu durduruyor mu?");
  const repo = await makeTempRepo();
  const logDir = await mkdtemp(join(tmpdir(), "agent-arena-phase3-ks-"));
  const sentinel = join(logDir, "STOP");
  try {
    await writeFile(sentinel, "stop", "utf8");
    const result = await runLoop({
      repoRoot: repo,
      killSwitchPath: sentinel,
      maxIterations: 5,
      debateRounds: 1,
      logDir,
    });
    console.log("  iterasyon: " + result.iterations.length + ", durus: " + result.stopReason);
    check("kill switch ile durdu", result.stopReason === "kill-switch", result.stopReason);
    check("hicbir iterasyon kosmadi (aninda durdu)", result.iterations.length === 0,
      result.iterations.length + " iterasyon");
  } finally {
    await rm(repo, { recursive: true, force: true });
    await rm(logDir, { recursive: true, force: true });
  }
}

async function main(): Promise<void> {
  console.log("=== agent-arena Phase 3 dogrulama ===");
  await quotaCheck();
  await killSwitchCheck();
  console.log("");
  if (failures === 0) {
    console.log("SONUC: TUM KONTROLLER GECTI");
  } else {
    console.log("SONUC: " + failures + " KONTROL BASARISIZ");
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("DOGRULAMA HATASI:", err);
  process.exitCode = 1;
});
