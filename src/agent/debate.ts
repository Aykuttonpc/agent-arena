import { join } from "node:path";
import { createCage } from "../cage/safe-commands.ts";
import { createEventLog, type EventLog } from "./event-log.ts";
import { ARBITER_SYSTEM, CRITIC_SYSTEM, PROPOSER_SYSTEM, runRole } from "./roles.ts";
import { runSingleTurn } from "./single-turn.ts";

const NL = String.fromCharCode(10);
const DEFAULT_ROUNDS = 2;
const DEFAULT_GOAL = "Bu depoya yapılacak, değerli, küçük ve güvenli bir iyileştirme bul.";
const REPO_SUMMARY_COMMITS = 5;

export interface DebateOptions {
  repoRoot: string;
  goal?: string;
  model?: string;
  rounds?: number;
  logDir?: string;
  log?: EventLog;
}

export interface DebateResult {
  goal: string;
  rounds: number;
  decision: string;
  applied: boolean;
  applyOutcome: string;
  logPath: string;
  totalCostUsd: number;
}

// Repo'nun kisa metin ozetini kafesten toplar; roller bunun uzerinden tartisir.
async function summarizeRepo(repoRoot: string): Promise<string> {
  const cage = createCage(repoRoot);
  const files = await cage.listFiles();
  const commits = await cage.getRecentCommits(REPO_SUMMARY_COMMITS);

  const parts: string[] = [];
  parts.push("Tracked files: " + files.join(", "));
  parts.push("Recent commits: " + commits.map((c) => c.subject).join(" | "));
  if (files.includes("README.md")) {
    parts.push("README.md content:" + NL + (await cage.readFile("README.md")));
  }
  return parts.join(NL + NL);
}

function section(label: string, body: string): string {
  return "=== " + label + " ===" + NL + body;
}

// 3 rol bir hedef uzerinde N tur tartisir, Hakem karar verir, karar kafesten uygulanir.
export async function runDebate(options: DebateOptions): Promise<DebateResult> {
  const goal = options.goal ?? DEFAULT_GOAL;
  const rounds = options.rounds ?? DEFAULT_ROUNDS;
  const logDir = options.logDir ?? join(process.cwd(), "logs");

  const log = options.log ?? (await createEventLog(logDir));
  await log.write("session_start", { goal, rounds });

  const summary = await summarizeRepo(options.repoRoot);
  await log.write("repo_summary", { summary });

  let totalCostUsd = 0;
  let critique = "";
  const transcript: string[] = [];

  for (let round = 1; round <= rounds; round += 1) {
    const proposerInput = [
      section("GOAL", goal),
      section("REPOSITORY", summary),
      critique.length > 0 ? section("PREVIOUS CRITIQUE", critique) : "",
    ].filter((s) => s.length > 0).join(NL + NL);
    const proposer = await runRole(PROPOSER_SYSTEM, proposerInput, options.model);
    totalCostUsd += proposer.costUsd;
    transcript.push("Round " + round + " - PROPOSER:" + NL + proposer.text);
    await log.write("debate_message", { round, role: "proposer", text: proposer.text });

    const criticInput = [
      section("GOAL", goal),
      section("REPOSITORY", summary),
      section("PROPOSAL", proposer.text),
    ].join(NL + NL);
    const critic = await runRole(CRITIC_SYSTEM, criticInput, options.model);
    totalCostUsd += critic.costUsd;
    critique = critic.text;
    transcript.push("Round " + round + " - CRITIC:" + NL + critic.text);
    await log.write("debate_message", { round, role: "critic", text: critic.text });
  }

  const arbiterInput = [
    section("GOAL", goal),
    section("REPOSITORY", summary),
    section("DEBATE TRANSCRIPT", transcript.join(NL + NL)),
  ].join(NL + NL);
  const arbiter = await runRole(ARBITER_SYSTEM, arbiterInput, options.model);
  totalCostUsd += arbiter.costUsd;
  const decision = arbiter.text.trim();
  await log.write("decision", { text: decision });

  const isDecision = decision.toUpperCase().startsWith("KARAR");
  let applied = false;
  let applyOutcome = "skipped";

  if (isDecision) {
    const colonIndex = decision.indexOf(":");
    const task = colonIndex >= 0 ? decision.slice(colonIndex + 1).trim() : decision;
    const applyResult = await runSingleTurn({ repoRoot: options.repoRoot, task, model: options.model });
    totalCostUsd += applyResult.costUsd;
    applied = true;
    applyOutcome = applyResult.outcome;
    await log.write("apply_result", {
      outcome: applyResult.outcome,
      toolsUsed: applyResult.toolsUsed,
      finalText: applyResult.finalText,
    });
  } else {
    await log.write("apply_result", { outcome: "skipped", reason: "arbiter did not decide" });
  }

  await log.write("session_end", { applied, applyOutcome, totalCostUsd });

  return { goal, rounds, decision, applied, applyOutcome, logPath: log.path, totalCostUsd };
}
