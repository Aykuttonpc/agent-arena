import { test } from "node:test";
import { strict as assert } from "node:assert";
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { CageViolationError } from "./errors.ts";
import { createCage } from "./safe-commands.ts";

const execFileAsync = promisify(execFile);

async function git(repoRoot: string, args: string[]): Promise<void> {
  await execFileAsync("git", ["-C", repoRoot, ...args]);
}

async function makeTempRepo(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "agent-arena-repo-"));
  await git(dir, ["init", "-b", "main"]);
  await git(dir, ["config", "user.name", "Test"]);
  await git(dir, ["config", "user.email", "test@test.local"]);
  await writeFile(join(dir, "README.md"), "baslangic", "utf8");
  await git(dir, ["add", "README.md"]);
  await git(dir, ["commit", "-m", "ilk commit"]);
  return dir;
}

async function withTempRepo(body: (repo: string) => Promise<void>): Promise<void> {
  const repo = await makeTempRepo();
  try {
    await body(repo);
  } finally {
    await rm(repo, { recursive: true, force: true });
  }
}

test("cage repo durumunu okuyabilir", () =>
  withTempRepo(async (repo) => {
    const cage = createCage(repo);
    assert.deepEqual(await cage.listFiles(), ["README.md"]);
    assert.equal(await cage.readFile("README.md"), "baslangic");
    assert.equal(await cage.getCurrentBranch(), "main");
    const commits = await cage.getRecentCommits();
    assert.equal(commits.length, 1);
    assert.equal(commits[0]?.subject, "ilk commit");
  }));

test("cage agent/* branch acip commit yapabilir", () =>
  withTempRepo(async (repo) => {
    const cage = createCage(repo);
    const branch = await cage.createBranch("ilk-deneme");
    assert.equal(branch, "agent/ilk-deneme");
    const sha = await cage.commitToBranch({
      branch,
      files: [{ path: "notlar/deneme.md", content: "merhaba" }],
      message: "deneme commit",
    });
    assert.match(sha, /^[0-9a-f]{40}$/);
    assert.equal(await cage.getCurrentBranch(), "agent/ilk-deneme");
    assert.equal(await cage.readFile("notlar/deneme.md"), "merhaba");
  }));

test("main branch'ine commit reddedilir", () =>
  withTempRepo(async (repo) => {
    const cage = createCage(repo);
    await assert.rejects(
      cage.commitToBranch({
        branch: "main",
        files: [{ path: "x.md", content: "x" }],
        message: "yasak commit",
      }),
      CageViolationError,
    );
  }));

test("repo disina cikan yol okumasi reddedilir", () =>
  withTempRepo(async (repo) => {
    const cage = createCage(repo);
    await assert.rejects(cage.readFile("../disarida.txt"), CageViolationError);
  }));

test(".git dizinine erisim reddedilir", () =>
  withTempRepo(async (repo) => {
    const cage = createCage(repo);
    await assert.rejects(cage.readFile(".git/config"), CageViolationError);
  }));

test(".git/hooks altina yazan commit reddedilir", () =>
  withTempRepo(async (repo) => {
    const cage = createCage(repo);
    const branch = await cage.createBranch("hook-denemesi");
    await assert.rejects(
      cage.commitToBranch({
        branch,
        files: [{ path: ".git/hooks/pre-commit", content: "kotucul" }],
        message: "hook enjeksiyonu",
      }),
      CageViolationError,
    );
  }));

test("bos commit mesaji reddedilir", () =>
  withTempRepo(async (repo) => {
    const cage = createCage(repo);
    const branch = await cage.createBranch("bos-mesaj");
    await assert.rejects(
      cage.commitToBranch({
        branch,
        files: [{ path: "a.md", content: "a" }],
        message: "   ",
      }),
      CageViolationError,
    );
  }));

test("gecersiz branch adi reddedilir", () =>
  withTempRepo(async (repo) => {
    const cage = createCage(repo);
    await assert.rejects(cage.createBranch("Gecersiz Ad!"), CageViolationError);
  }));
