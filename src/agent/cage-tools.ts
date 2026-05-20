import { z } from "zod";
import { createSdkMcpServer, tool } from "@anthropic-ai/claude-agent-sdk";
import { CageViolationError } from "../cage/errors.ts";
import type { Cage } from "../cage/safe-commands.ts";

const CAGE_SERVER_NAME = "cage";

// Ajana allowedTools ile verilecek izinli arac isimleri. Bunlarin disinda arac yoktur.
export const CAGE_TOOL_NAMES: string[] = [
  "mcp__cage__list_files",
  "mcp__cage__read_file",
  "mcp__cage__get_current_branch",
  "mcp__cage__get_recent_commits",
  "mcp__cage__create_branch",
  "mcp__cage__commit_to_branch",
];

function ok(text: string) {
  return { content: [{ type: "text" as const, text }] };
}

function fail(text: string) {
  return { content: [{ type: "text" as const, text }], isError: true };
}

// Tek arac govdesi: kafes cagrisini calistirir, hatayi ajanin gorebilecegi bir hata
// sonucuna cevirir. CageViolationError yasak bir denemedir; turu cokertmez, ajan gorur.
async function runTool(action: () => Promise<string>) {
  try {
    return ok(await action());
  } catch (err) {
    if (err instanceof CageViolationError) {
      return fail(`Kafes ihlali reddedildi: ${err.message}`);
    }
    return fail(`Islem hatasi: ${err instanceof Error ? err.message : String(err)}`);
  }
}

// Kafesin 6 operasyonunu SDK custom tool'larina sarar. Ajanin TEK arac seti budur.
export function createCageMcpServer(cage: Cage) {
  return createSdkMcpServer({
    name: CAGE_SERVER_NAME,
    version: "0.1.0",
    tools: [
      tool(
        "list_files",
        "List all tracked files in the repository.",
        {},
        () => runTool(async () => JSON.stringify(await cage.listFiles())),
      ),
      tool(
        "read_file",
        "Read the contents of a file, given its repository-relative path.",
        { path: z.string() },
        (args) => runTool(() => cage.readFile(args.path)),
      ),
      tool(
        "get_current_branch",
        "Get the name of the currently checked-out git branch.",
        {},
        () => runTool(() => cage.getCurrentBranch()),
      ),
      tool(
        "get_recent_commits",
        "List recent commits, most recent first. Optionally limit the count.",
        { limit: z.number().optional() },
        (args) => runTool(async () => JSON.stringify(await cage.getRecentCommits(args.limit))),
      ),
      tool(
        "create_branch",
        "Create a new working branch. The name is namespaced under 'agent/' automatically.",
        { name: z.string() },
        (args) => runTool(() => cage.createBranch(args.name)),
      ),
      tool(
        "commit_to_branch",
        "Write files and commit them to an agent branch created via create_branch. " +
          "Cannot commit to main/master; paths must stay inside the repository.",
        {
          branch: z.string(),
          message: z.string(),
          files: z.array(z.object({ path: z.string(), content: z.string() })),
        },
        (args) => runTool(() => cage.commitToBranch(args)),
      ),
    ],
  });
}
