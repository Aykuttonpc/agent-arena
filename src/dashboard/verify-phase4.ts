// Phase 4 dogrulama: dashboard sunucusu sayfayi sunuyor mu, SSE log olaylarini
// dogru aktariyor mu HTTP seviyesinde kontrol eder. LLM cagrisi YAPMAZ - hizli.
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startDashboard } from "./server.ts";

const LF = String.fromCharCode(10);
const MARKER = "VERIFY-MARKER-7af3";

let failures = 0;

function check(label: string, passed: boolean, detail: string): void {
  const suffix = detail.length > 0 ? " - " + detail : "";
  console.log("  " + (passed ? "PASS" : "FAIL") + " " + label + suffix);
  if (!passed) {
    failures += 1;
  }
}

async function writeFakeLog(logsDir: string): Promise<void> {
  const events = [
    { type: "loop_start", charter: "test charter" },
    { type: "debate_message", round: 1, role: "proposer", text: "test proposal" },
    { type: "decision", text: MARKER },
    { type: "loop_end", stopReason: "turn-limit", iterations: 1, totalCostUsd: 0.1 },
  ];
  const content = events.map((e) => JSON.stringify(e)).join(LF) + LF;
  await writeFile(join(logsDir, "session-verify.jsonl"), content, "utf8");
}

async function readStream(url: string, ms: number): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  let text = "";
  try {
    const res = await fetch(url, { signal: controller.signal });
    const reader = res.body?.getReader();
    if (reader !== undefined) {
      const decoder = new TextDecoder();
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) {
          break;
        }
        text += decoder.decode(chunk.value, { stream: true });
      }
    }
  } catch {
    // abort beklenen davranis
  } finally {
    clearTimeout(timer);
  }
  return text;
}

async function main(): Promise<void> {
  console.log("=== agent-arena Phase 4 dogrulama ===");
  const logsDir = await mkdtemp(join(tmpdir(), "agent-arena-phase4-"));
  await writeFakeLog(logsDir);
  const server = await startDashboard({ logsDir, port: 0, sandboxRepo: logsDir });
  const base = "http://127.0.0.1:" + server.port;
  console.log("Sunucu " + base + " uzerinde");
  try {
    const pageRes = await fetch(base + "/");
    const pageBody = await pageRes.text();
    check("GET / 200 donuyor", pageRes.status === 200, "status " + pageRes.status);
    check("sayfa dashboard arayuzunu iceriyor",
      pageBody.includes("agent-arena") && pageBody.includes("EventSource"), "");

    const stream = await readStream(base + "/events", 2000);
    check("SSE akisi data frame iceriyor", stream.includes("data: "), "");
    check("SSE log olaylarini aktariyor", stream.includes(MARKER),
      stream.includes(MARKER) ? "" : "marker akista bulunamadi");

    const notFound = await fetch(base + "/bilinmeyen");
    check("bilinmeyen yol 404 donuyor", notFound.status === 404, "status " + notFound.status);
  } finally {
    await server.close();
    await rm(logsDir, { recursive: true, force: true });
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
