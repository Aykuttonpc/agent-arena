import { access, mkdir, writeFile } from "node:fs/promises";
import { delimiter, dirname, join } from "node:path";
import { resolveGit, runGit } from "./cage/git.ts";
import { startDashboard } from "./dashboard/server.ts";

const NL = String.fromCharCode(10);
const ROOT = process.cwd();
const SANDBOX = join(ROOT, "sandbox");
const LOGS = join(ROOT, "logs");

async function exists(path: string): Promise<boolean> {
  return access(path).then(() => true, () => false);
}

// git PATH'te degilse bulunan yolun dizinini PATH'e ekler; boylece alt surecler
// (Agent SDK'nin spawn ettigi Claude Code dahil) de git'i gorebilir.
async function ensureGitOnPath(): Promise<void> {
  const gitExe = await resolveGit();
  if (gitExe === "git") {
    return;
  }
  const gitDir = dirname(gitExe);
  process.env["PATH"] = gitDir + delimiter + (process.env["PATH"] ?? "");
}

// sandbox/ bir git repo'su degilse init eder + baslangic commit'i atar; varsa korur.
async function ensureSandboxRepo(): Promise<void> {
  await mkdir(SANDBOX, { recursive: true });
  if (await exists(join(SANDBOX, ".git"))) {
    return;
  }
  await runGit(SANDBOX, ["init", "-b", "main"]);
  await runGit(SANDBOX, ["config", "user.name", "sandbox"]);
  await runGit(SANDBOX, ["config", "user.email", "sandbox@agent-arena.local"]);
  const readme = "# agent-arena sandbox" + NL + NL
    + "Bu depo uzerinde otonom ajan ekibi calisir." + NL;
  await writeFile(join(SANDBOX, "README.md"), readme, "utf8");
  await runGit(SANDBOX, ["add", "README.md"]);
  await runGit(SANDBOX, ["commit", "-m", "baslangic"]);
}

// npm start: git'i bulur, sandbox repo'yu hazirlar, dashboard sunucusunu acar.
async function main(): Promise<void> {
  await ensureGitOnPath();
  await ensureSandboxRepo();
  await mkdir(LOGS, { recursive: true });
  const dashboard = await startDashboard({ sandboxRepo: SANDBOX, logsDir: LOGS });

  console.log("");
  console.log("  agent-arena hazir.");
  console.log("  Dashboard:  http://127.0.0.1:" + dashboard.port);
  console.log("");
  console.log("  Tarayicidan ac; Baslat / Durdur dugmeleriyle yonet.");
  console.log("  Sunucuyu kapatmak icin Ctrl+C.");
  console.log("");
}

main().catch((err) => {
  console.error("LAUNCH HATASI:", err);
  process.exitCode = 1;
});
