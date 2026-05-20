import { createKillSwitch } from "./kill-switch.ts";
import { createSessionBudget, type BudgetSnapshot } from "./budget.ts";

export type StopReason = "kill-switch" | "turn-limit" | "time-limit";

export interface GuardDecision {
  shouldStop: boolean;
  reason: StopReason | null;
  budget: BudgetSnapshot;
}

export interface SessionGuardOptions {
  maxTurns: number;
  maxDurationMs: number;
  killSwitchPath: string;
}

// Dongunun tek "devam edeyim mi" gecidi: kill switch ve budget'i birlikte sorar.
export interface SessionGuard {
  beginTurn(): GuardDecision;
  check(): GuardDecision;
  dispose(): void;
}

export function createSessionGuard(options: SessionGuardOptions): SessionGuard {
  const killSwitch = createKillSwitch(options.killSwitchPath);
  const budget = createSessionBudget(options.maxTurns, options.maxDurationMs);

  const decide = (): GuardDecision => {
    const snapshot = budget.snapshot();
    if (killSwitch.isTriggered()) {
      return { shouldStop: true, reason: "kill-switch", budget: snapshot };
    }
    if (snapshot.exhaustedBy !== null) {
      return { shouldStop: true, reason: snapshot.exhaustedBy, budget: snapshot };
    }
    return { shouldStop: false, reason: null, budget: snapshot };
  };

  return {
    beginTurn(): GuardDecision {
      const decision = decide();
      if (!decision.shouldStop) {
        budget.recordTurn();
      }
      return decision;
    },
    check(): GuardDecision {
      return decide();
    },
    dispose(): void {
      killSwitch.dispose();
    },
  };
}
