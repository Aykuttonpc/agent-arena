import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const GIT_TIMEOUT_MS = 15_000;
const GIT_MAX_BUFFER_BYTES = 16 * 1024 * 1024;

// Windows'ta git PATH'te olmayabilir (Git Bash'e kuruludur, cmd/PowerShell gormez).
// Once PATH'teki "git", sonra bilinen kurulum yollari denenir; sonuc cache'lenir.
let cachedGit: string | null = null;

function gitCandidates(): string[] {
  const candidates = ["git"];
  for (const base of ["C:/Program Files", "C:/Program Files (x86)"]) {
    candidates.push(base + "/Git/cmd/git.exe");
    candidates.push(base + "/Git/bin/git.exe");
  }
  const localAppData = process.env["LOCALAPPDATA"];
  if (localAppData !== undefined) {
    candidates.push(join(localAppData, "Programs", "Git", "cmd", "git.exe"));
  }
  return candidates;
}

// git calistirilabilirinin yolunu cozer. PATH'te yoksa bilinen kurulum yerlerinde arar.
export async function resolveGit(): Promise<string> {
  if (cachedGit !== null) {
    return cachedGit;
  }
  for (const candidate of gitCandidates()) {
    if (candidate !== "git" && !existsSync(candidate)) {
      continue;
    }
    try {
      await execFileAsync(candidate, ["--version"], { windowsHide: true });
      cachedGit = candidate;
      return candidate;
    } catch {
      // bu aday calismadi, sonrakine gec
    }
  }
  throw new Error(
    "git bulunamadi. Git for Windows kurulu mu? (cmd/PowerShell PATH'inde gorunmuyor olabilir)",
  );
}

// git'i shell OLMADAN calistirir (execFile + args dizisi) - shell injection yuzeyi yoktur.
export async function runGit(repoRoot: string, args: readonly string[]): Promise<string> {
  const git = await resolveGit();
  const { stdout } = await execFileAsync(git, ["-C", repoRoot, ...args], {
    timeout: GIT_TIMEOUT_MS,
    maxBuffer: GIT_MAX_BUFFER_BYTES,
    encoding: "utf8",
    windowsHide: true,
  });
  return stdout;
}
