export type BudgetLimit = "turn-limit" | "time-limit";

export interface BudgetSnapshot {
  turnsUsed: number;
  maxTurns: number;
  elapsedMs: number;
  maxDurationMs: number;
  exhausted: boolean;
  exhaustedBy: BudgetLimit | null;
}

export interface SessionBudget {
  recordTurn(): void;
  snapshot(): BudgetSnapshot;
  isExhausted(): boolean;
}

// Bir seansin kaynak siniri: tur sayisi + duvar saati. Limitlerden biri dolunca seans biter.
export function createSessionBudget(maxTurns: number, maxDurationMs: number): SessionBudget {
  if (!Number.isInteger(maxTurns) || maxTurns < 1) {
    throw new RangeError(`maxTurns 1 veya uzeri bir tamsayi olmali, gelen: ${maxTurns}`);
  }
  if (!Number.isFinite(maxDurationMs) || maxDurationMs <= 0) {
    throw new RangeError(`maxDurationMs pozitif olmali, gelen: ${maxDurationMs}`);
  }

  const startedAt = Date.now();
  let turnsUsed = 0;

  const exhaustedBy = (): BudgetLimit | null => {
    if (turnsUsed >= maxTurns) {
      return "turn-limit";
    }
    if (Date.now() - startedAt >= maxDurationMs) {
      return "time-limit";
    }
    return null;
  };

  return {
    recordTurn(): void {
      turnsUsed += 1;
    },
    snapshot(): BudgetSnapshot {
      const limit = exhaustedBy();
      return {
        turnsUsed,
        maxTurns,
        elapsedMs: Date.now() - startedAt,
        maxDurationMs,
        exhausted: limit !== null,
        exhaustedBy: limit,
      };
    },
    isExhausted(): boolean {
      return exhaustedBy() !== null;
    },
  };
}
