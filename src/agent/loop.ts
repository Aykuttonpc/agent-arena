import { join } from "node:path";
import { createSessionGuard } from "../cage/session-guard.ts";
import { CHARTER } from "./charter.ts";
import { runDebate } from "./debate.ts";
import { createEventLog } from "./event-log.ts";

const DEFAULT_MAX_ITERATIONS = 3;
const DEFAULT_MAX_DURATION_MS = 15 * 60 * 1000;
const DEFAULT_DEBATE_ROUNDS = 2;

export interface LoopOptions {
  repoRoot: string;
  killSwitchPath: string;
  charter?: string;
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

// Asama 2 debate'ini donguye sarar. Her tur once session-guard kontrol edilir;
// tur kotasi/sure limiti dolunca ya da kill switch'te dongu temiz durur.
export async function runLoop(options: LoopOptions): Promise<LoopResult> {
  const charter = options.charter ?? CHARTER;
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

  await log.write("loop_start", { charter, maxIterations });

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
      await log.write("iteration_end", { iteration: iterationCount, applied: debate.applied });
    }
  } finally {
    guard.dispose();
  }

  await log.write("loop_end", { stopReason, iterations: iterationCount, totalCostUsd });
  return { iterations, stopReason, totalCostUsd, logPath: log.path };
}
