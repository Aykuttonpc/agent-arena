// Phase 2 dogrulama: gercek bir muzakere kosturur, kararin uygulandigini ve
// loglarin tam oldugunu kontrol eder. LLM cagrisi yapar; elle calistirilir.
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { createCage } from "../cage/safe-commands.ts";
import { runDebate } from "./debate.ts";

const execFileAsync = promisify(execFile);
const LF = String.fromCharCode(10);

async function git(repoRoot: string, args: string[]): Promise<void> {
  await execFileAsync("git", ["-C", repoRoot, ...args]);
}

async function makeTempRepo(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "agent-arena-phase2-"));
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

async function readLogTypes(logPath: string): Promise<string[]> {
  const content = await readFile(logPath, "utf8");
  const types: string[] = [];
  for (const line of content.split(LF)) {
    if (line.trim().length === 0) {
      continue;
    }
    const parsed = JSON.parse(line) as { type?: unknown };
    types.push(typeof parsed.type === "string" ? parsed.type : "");
  }
  return types;
}

async function main(): Promise<void> {
  console.log("=== agent-arena Phase 2 dogrulama ===");
  const repo = await makeTempRepo();
  const logDir = await mkdtemp(join(tmpdir(), "agent-arena-phase2-logs-"));
  try {
    console.log("Muzakere kosuluyor (Oneren / Elestiren / Hakem)...");
    const result = await runDebate({ repoRoot: repo, logDir });
    console.log("  karar: " + result.decision.slice(0, 200));
    console.log("  uygulandi: " + result.applied + " (" + result.applyOutcome
      + "), maliyet $" + result.totalCostUsd.toFixed(4));

    const types = await readLogTypes(result.logPath);
    const debateMessages = types.filter((t) => t === "debate_message").length;
    console.log("  log olaylari: " + types.join(", "));

    check("muzakere mesajlari log'da", debateMessages === result.rounds * 2,
      debateMessages + " mesaj (beklenen " + result.rounds * 2 + ")");
    check("Hakem karari verildi", result.decision.length > 0, "");
    check("karar uygulandi", result.applied && result.applyOutcome === "success",
      result.applyOutcome);

    for (const required of ["session_start", "repo_summary", "decision", "apply_result", "session_end"]) {
      check("log: " + required + " olayi var", types.includes(required), "");
    }

    const branch = await createCage(repo).getCurrentBranch();
    check("degisiklik agent/* branch'inde", branch.startsWith("agent/"), branch);
  } finally {
    await rm(repo, { recursive: true, force: true });
    await rm(logDir, { recursive: true, force: true });
  }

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
