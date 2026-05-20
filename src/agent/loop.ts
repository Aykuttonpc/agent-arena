import { join } from "node:path";
import { runGit } from "../cage/git.ts";
import { createSessionGuard } from "../cage/session-guard.ts";
import { CHARTER } from "./charter.ts";
import { DEFAULT_MODEL } from "./models.ts";
import { runDebate } from "./debate.ts";
import { createEventLog, type EventLog } from "./event-log.ts";

// Varsayilan: sinirsiz — dongu yalnizca kill switch (Durdur) ile durur.
const DEFAULT_MAX_ITERATIONS = Number.POSITIVE_INFINITY;
const DEFAULT_MAX_DURATION_MS = Number.POSITIVE_INFINITY;
const DEFAULT_DEBATE_ROUNDS = 2;

export interface LoopOptions {
  repoRoot: string;
  killSwitchPath: string;
  charter?: string;
  model?: string;
  maxIterations?: number;
  maxDurationMs?: number;
  debateRounds?: number;
  logDir?: string;
}

export interface LoopIterationSummary {
  iteration: number;
  decision: string;
  applied: boolean;
  applyOutcome: string;
  costUsd: number;
}

export interface LoopResult {
  iterations: LoopIterationSummary[];
  stopReason: string;
  totalCostUsd: number;
  logPath: string;
}

// Biten gorevin agent/* branch'ini main'e birlestirir, sonra her seyi remote'a push
// eder. Merge'i loop (guvenilir kod) yapar, ajan degil. origin yoksa push atlanir;
// bir adim basarisiz olursa loop cokmez, olay log'lanir.
async function publishIteration(repoRoot: string, log: EventLog): Promise<void> {
  try {
    const branch = (await runGit(repoRoot, ["branch", "--show-current"])).trim();
    if (branch.startsWith("agent/")) {
      await runGit(repoRoot, ["switch", "main"]);
      await runGit(repoRoot, ["merge", "--ff-only", branch]);
      await log.write("merged", { branch });
    }
  } catch (err) {
    await log.write("merge_failed", {
      error: err instanceof Error ? err.message : String(err),
    });
  }

  try {
    await runGit(repoRoot, ["remote", "get-url", "origin"]);
  } catch {
    return;
  }
  try {
    await runGit(repoRoot, ["push", "origin", "--all"]);
    await log.write("pushed", {});
  } catch (err) {
    await log.write("push_failed", {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

// Asama 2 debate'ini donguye sarar. Her tur once session-guard kontrol edilir;
// tur kotasi/sure limiti dolunca ya da kill switch'te dongu temiz durur.
export async function runLoop(options: LoopOptions): Promise<LoopResult> {
  const charter = options.charter ?? CHARTER;
  const model = options.model ?? DEFAULT_MODEL;
  const debateRounds = options.debateRounds ?? DEFAULT_DEBATE_ROUNDS;
  const maxIterations = options.maxIterations ?? DEFAULT_MAX_ITERATIONS;
  const logDir = options.logDir ?? join(process.cwd(), "logs");

  const log = await createEventLog(logDir);
  const guard = createSessionGuard({
    maxTurns: maxIterations,
    maxDurationMs: options.maxDurationMs ?? DEFAULT_MAX_DURATION_MS,
    killSwitchPath: options.killSwitchPath,
  });

  const iterations: LoopIterationSummary[] = [];
  let totalCostUsd = 0;
  let stopReason = "unknown";
  let iterationCount = 0;

  await log.write("loop_start", { charter, model, maxIterations });

  try {
    for (;;) {
      const decision = guard.beginTurn();
      if (decision.shouldStop) {
        stopReason = decision.reason ?? "unknown";
        break;
      }
      iterationCount += 1;
      await log.write("iteration_start", { iteration: iterationCount });

      const debate = await runDebate({
        repoRoot: options.repoRoot,
        goal: charter,
        rounds: debateRounds,
        model,
        log,
      });
      totalCostUsd += debate.totalCostUsd;
      iterations.push({
        iteration: iterationCount,
        decision: debate.decision,
        applied: debate.applied,
        applyOutcome: debate.applyOutcome,
        costUsd: debate.totalCostUsd,
      });
      await log.write("iteration_end", { iteration: iterationCount, applied: debate.applied, totalCostUsd });
      await publishIteration(options.repoRoot, log);
    }
  } finally {
    guard.dispose();
  }

  await log.write("loop_end", { stopReason, iterations: iterationCount, totalCostUsd });
  return { iterations, stopReason, totalCostUsd, logPath: log.path };
}
