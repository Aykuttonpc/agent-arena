// Phase 5 dogrulama: prompt evrim mekanizmasi - varyant uretiliyor, izole test
// ediliyor, skorlaniyor, iyi olan seciliyor mu. LLM cagrisi yapar; elle calistirilir.
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PROPOSER_SYSTEM } from "./roles.ts";
import { evolvePrompt } from "./evolve.ts";

const LF = String.fromCharCode(10);

let failures = 0;

function check(label: string, passed: boolean, detail: string): void {
  const suffix = detail.length > 0 ? " - " + detail : "";
  console.log("  " + (passed ? "PASS" : "FAIL") + " " + label + suffix);
  if (!passed) {
    failures += 1;
  }
}

function isScore(n: number): boolean {
  return Number.isFinite(n) && n >= 0 && n <= 10;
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
  console.log("=== agent-arena Phase 5 dogrulama ===");
  const logDir = await mkdtemp(join(tmpdir(), "agent-arena-phase5-"));
  try {
    console.log("Evrim kosuluyor (varyant uret -> izole test -> skorla -> sec)...");
    const result = await evolvePrompt({
      rolePrompt: PROPOSER_SYSTEM,
      task: "Propose one small improvement to a TypeScript utility library's README file.",
      logDir,
    });
    console.log("  baseline skor: " + result.baseline.score
      + ", varyant skor: " + result.variant.score + ", kabul: " + result.accepted);

    check("varyant prompt uretildi", result.variant.prompt.length > 0, "");
    check("varyant baseline'dan farkli",
      result.variant.prompt !== result.baseline.prompt, "");
    check("iki taraf da cikti uretti",
      result.baseline.output.length > 0 && result.variant.output.length > 0, "");
    check("iki taraf da 0-10 skorlandi",
      isScore(result.baseline.score) && isScore(result.variant.score),
      "baseline " + result.baseline.score + " / varyant " + result.variant.score);

    const expectedChoice = result.variant.score > result.baseline.score
      ? result.variant.prompt
      : result.baseline.prompt;
    check("daha yuksek skorlu prompt secildi", result.chosenPrompt === expectedChoice, "");

    const types = await readLogTypes(result.logPath);
    check("evrim olaylari log'da",
      types.includes("evolve_variant") && types.includes("evolve_result"),
      types.join(", "));
  } finally {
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
