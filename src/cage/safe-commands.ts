import { mkdir, readFile as fsReadFile, writeFile as fsWriteFile } from "node:fs/promises";
import { dirname, relative, sep } from "node:path";
import { CageViolationError } from "./errors.ts";
import { resolveRepoPath } from "./repo-path.ts";
import { runGit } from "./git.ts";

const AGENT_BRANCH_PREFIX = "agent/";
const BRANCH_NAME_PATTERN = /^[a-z0-9][a-z0-9._-]{0,60}$/;
const MAX_COMMIT_FILES = 20;
const MAX_COMMIT_MESSAGE_LENGTH = 1000;
const DEFAULT_COMMIT_LIMIT = 10;
const MAX_COMMIT_LIMIT = 50;
const AGENT_NAME = "agent-arena";
const AGENT_EMAIL = "agent@agent-arena.local";

// git --format icindeki %x00, ciktida NUL bayti uretir; commit alanlari bununla ayrilir.
const NUL = String.fromCharCode(0);
const LF = String.fromCharCode(10);

export interface CommitInfo {
  sha: string;
  subject: string;
  author: string;
  date: string;
}

export interface FileWrite {
  path: string;
  content: string;
}

export interface CommitInput {
  branch: string;
  files: readonly FileWrite[];
  message: string;
}

// Ajanin repo'ya dokunabildigi TEK arayuz. Ham git/shell yoktur; bu alti metodun
// disinda bir yetenek bilincli olarak mevcut degildir - allowlist'in kendisi budur.
export interface Cage {
  listFiles(): Promise<string[]>;
  readFile(path: string): Promise<string>;
  getCurrentBranch(): Promise<string>;
  getRecentCommits(limit?: number): Promise<CommitInfo[]>;
  createBranch(name: string): Promise<string>;
  commitToBranch(input: CommitInput): Promise<string>;
}

export function createCage(repoRoot: string): Cage {
  return {
    listFiles: () => listFiles(repoRoot),
    readFile: (path) => readRepoFile(repoRoot, path),
    getCurrentBranch: () => getCurrentBranch(repoRoot),
    getRecentCommits: (limit) => getRecentCommits(repoRoot, limit),
    createBranch: (name) => createBranch(repoRoot, name),
    commitToBranch: (input) => commitToBranch(repoRoot, input),
  };
}

async function listFiles(repoRoot: string): Promise<string[]> {
  const stdout = await runGit(repoRoot, ["ls-files"]);
  return splitNonEmpty(stdout, LF);
}

async function readRepoFile(repoRoot: string, path: string): Promise<string> {
  return fsReadFile(resolveRepoPath(repoRoot, path), "utf8");
}

async function getCurrentBranch(repoRoot: string): Promise<string> {
  const stdout = await runGit(repoRoot, ["rev-parse", "--abbrev-ref", "HEAD"]);
  return stdout.trim();
}

async function getRecentCommits(repoRoot: string, limit?: number): Promise<CommitInfo[]> {
  const format = ["%H", "%s", "%an", "%aI"].join("%x00");
  const stdout = await runGit(repoRoot, [
    "log",
    `--max-count=${clampLimit(limit)}`,
    `--format=${format}`,
  ]);
  return splitNonEmpty(stdout, LF).map(parseCommitLine);
}

async function createBranch(repoRoot: string, name: string): Promise<string> {
  const branch = toAgentBranch(name);
  await runGit(repoRoot, ["switch", "-c", branch]);
  return branch;
}

async function commitToBranch(repoRoot: string, input: CommitInput): Promise<string> {
  const branch = assertAgentBranch(input.branch);
  const message = normalizeMessage(input.message);
  assertFileCount(input.files);

  await runGit(repoRoot, ["switch", branch]);

  const stagedPaths: string[] = [];
  for (const file of input.files) {
    const absolute = resolveRepoPath(repoRoot, file.path);
    await mkdir(dirname(absolute), { recursive: true });
    await fsWriteFile(absolute, file.content, "utf8");
    stagedPaths.push(relative(repoRoot, absolute).split(sep).join("/"));
  }

  await runGit(repoRoot, ["add", "--", ...stagedPaths]);
  await runGit(repoRoot, [
    "-c", `user.name=${AGENT_NAME}`,
    "-c", `user.email=${AGENT_EMAIL}`,
    "commit", "-m", message,
  ]);
  return (await runGit(repoRoot, ["rev-parse", "HEAD"])).trim();
}

// Ajanin yazimlari yalnizca "agent/*" namespace'inde yasar - main/master yapisal olarak korunur.
function toAgentBranch(name: string): string {
  const bare = name.startsWith(AGENT_BRANCH_PREFIX)
    ? name.slice(AGENT_BRANCH_PREFIX.length)
    : name;
  assertValidBareBranch(bare);
  return `${AGENT_BRANCH_PREFIX}${bare}`;
}

function assertAgentBranch(branch: string): string {
  if (!branch.startsWith(AGENT_BRANCH_PREFIX)) {
    throw new CageViolationError(
      `Sadece "${AGENT_BRANCH_PREFIX}*" branch'lerine commit'lenebilir; reddedildi: ${branch}`,
    );
  }
  assertValidBareBranch(branch.slice(AGENT_BRANCH_PREFIX.length));
  return branch;
}

function assertValidBareBranch(bare: string): void {
  if (!BRANCH_NAME_PATTERN.test(bare) || bare.includes("..")) {
    throw new CageViolationError(`Gecersiz branch adi: ${bare}`);
  }
}

function normalizeMessage(message: string): string {
  const trimmed = message.trim();
  if (trimmed.length === 0) {
    throw new CageViolationError("Commit mesaji bos olamaz.");
  }
  if (trimmed.length > MAX_COMMIT_MESSAGE_LENGTH) {
    throw new CageViolationError(`Commit mesaji ${MAX_COMMIT_MESSAGE_LENGTH} karakteri asamaz.`);
  }
  return trimmed;
}

function assertFileCount(files: readonly FileWrite[]): void {
  if (files.length === 0) {
    throw new CageViolationError("Commit en az bir dosya icermeli.");
  }
  if (files.length > MAX_COMMIT_FILES) {
    throw new CageViolationError(
      `Tek commit'te en fazla ${MAX_COMMIT_FILES} dosya; gelen: ${files.length}`,
    );
  }
}

function clampLimit(limit?: number): number {
  if (limit === undefined || !Number.isInteger(limit) || limit < 1) {
    return DEFAULT_COMMIT_LIMIT;
  }
  return Math.min(limit, MAX_COMMIT_LIMIT);
}

function splitNonEmpty(text: string, separator: string): string[] {
  return text.split(separator).filter((part) => part.length > 0);
}

function parseCommitLine(line: string): CommitInfo {
  const [sha, subject, author, date] = line.split(NUL);
  return { sha: sha ?? "", subject: subject ?? "", author: author ?? "", date: date ?? "" };
}
