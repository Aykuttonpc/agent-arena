import { join } from "node:path";
import { createEventLog, type EventLog } from "./event-log.ts";
import { runRole } from "./roles.ts";

const NL = String.fromCharCode(10);
const MAX_SCORE = 10;

const MUTATOR_SYSTEM = `You are a prompt engineer. You are given the system prompt of a role in an automated engineering team. Produce an improved version of that prompt: clearer and more likely to produce focused, concrete, high-quality output. Keep the role's purpose identical — only sharpen the instructions. Reply with ONLY the new prompt text, nothing else.`;

const JUDGE_SYSTEM = `You are an impartial evaluator. You are given a TASK and a RESPONSE produced for it. Score the response from 0 to 10 for how well it accomplishes the task: concrete, focused, genuinely useful. Reply with ONLY a single number from 0 to 10, nothing else.`;

export interface EvolveOptions {
  rolePrompt: string;
  task: string;
  logDir?: string;
  log?: EventLog;
}

export interface PromptVersion {
  label: string;
  prompt: string;
  output: string;
  score: number;
}

export interface EvolveResult {
  baseline: PromptVersion;
  variant: PromptVersion;
  accepted: boolean;
  chosenPrompt: string;
  logPath: string;
}

function clampScore(n: number): number {
  if (Number.isNaN(n)) {
    return 0;
  }
  return Math.max(0, Math.min(MAX_SCORE, n));
}

// Judge ciktisindan sayiyi regex'siz cikarir.
function parseScore(text: string): number {
  const trimmed = text.trim();
  const direct = Number.parseFloat(trimmed);
  if (!Number.isNaN(direct)) {
    return clampScore(direct);
  }
  for (let i = 0; i < trimmed.length; i += 1) {
    const c = trimmed[i];
    if (c !== undefined && c >= "0" && c <= "9") {
      return clampScore(Number.parseFloat(trimmed.slice(i)));
    }
  }
  return 0;
}

function judgeInput(task: string, output: string): string {
  return "TASK:" + NL + task + NL + NL + "RESPONSE:" + NL + output;
}

async function scoreOutput(task: string, output: string): Promise<number> {
  const reply = await runRole(JUDGE_SYSTEM, judgeInput(task, output));
  return parseScore(reply.text);
}

// Bir rol-promptunun varyantini uretir, baseline ile varyanti izole kosturur, her
// birini skorlar, yuksek skorlu prompt'u secer. Mekanizma: vary -> test -> score -> keep-better.
export async function evolvePrompt(options: EvolveOptions): Promise<EvolveResult> {
  const log = options.log ?? (await createEventLog(options.logDir ?? join(process.cwd(), "logs")));
  await log.write("evolve_start", { task: options.task });

  const mutation = await runRole(MUTATOR_SYSTEM, options.rolePrompt);
  const variantPrompt = mutation.text.trim();
  await log.write("evolve_variant", { prompt: variantPrompt });

  const baselineRun = await runRole(options.rolePrompt, options.task);
  const variantRun = await runRole(variantPrompt, options.task);

  const baselineScore = await scoreOutput(options.task, baselineRun.text);
  const variantScore = await scoreOutput(options.task, variantRun.text);

  const accepted = variantScore > baselineScore;
  const baseline: PromptVersion = {
    label: "baseline",
    prompt: options.rolePrompt,
    output: baselineRun.text,
    score: baselineScore,
  };
  const variant: PromptVersion = {
    label: "variant",
    prompt: variantPrompt,
    output: variantRun.text,
    score: variantScore,
  };
  const chosenPrompt = accepted ? variantPrompt : options.rolePrompt;

  await log.write("evolve_result", { baselineScore, variantScore, accepted });
  await log.write("evolve_end", { accepted });

  return { baseline, variant, accepted, chosenPrompt, logPath: log.path };
}
