import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createReadStream } from "node:fs";
import { readFile, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { runLoop } from "../agent/loop.ts";
import { resolveModel } from "../agent/models.ts";

const NL = String.fromCharCode(10);
const DEFAULT_PORT = 4178;
const HOST = "127.0.0.1";
const POLL_MS = 500;
const HERE = dirname(fileURLToPath(import.meta.url));

export interface DashboardOptions {
  sandboxRepo: string;
  logsDir?: string;
  port?: number;
}

export interface DashboardServer {
  port: number;
  close(): Promise<void>;
}

interface LoopState {
  active: boolean;
}

interface RequestContext {
  logsDir: string;
  sandboxRepo: string;
  state: LoopState;
}

async function newestLog(logsDir: string): Promise<string | null> {
  const entries = await readdir(logsDir).catch(() => [] as string[]);
  const sessions = entries
    .filter((n) => n.startsWith("session-") && n.endsWith(".jsonl"))
    .sort();
  const last = sessions.at(-1);
  return last === undefined ? null : join(logsDir, last);
}

// Dosyanin `start` byte offset'inden sonuna kadarki ham baytlarini okur. FS hatasi
// yutulur: dosya, seans rotasyonu sirasinda kisa sure erisilemez olabilir.
async function readFrom(path: string, start: number): Promise<Buffer> {
  const chunks: Buffer[] = [];
  try {
    for await (const chunk of createReadStream(path, { start })) {
      chunks.push(chunk as Buffer);
    }
  } catch {
    return Buffer.alloc(0);
  }
  return Buffer.concat(chunks);
}

// SSE: en yeni log dosyasini artimli tail eder; her POLL_MS'de yalnizca dosyaya
// eklenen yeni baytlari okur. Yeni bir seans baslarsa otomatik ona gecer.
async function streamEvents(logsDir: string, res: ServerResponse): Promise<void> {
  res.writeHead(200, {
    "content-type": "text/event-stream",
    "cache-control": "no-cache",
    connection: "keep-alive",
  });
  let alive = true;
  res.on("close", () => {
    alive = false;
  });

  let current: string | null = null;
  let offset = 0;
  // Yarim satir veya yarim UTF-8 karakteri tasiyabildigi icin string degil Buffer:
  // bir satir yalnizca tam (newline ile biten) oldugunda decode edilir.
  let pending = Buffer.alloc(0);
  while (alive && !res.writableEnded) {
    const newest = await newestLog(logsDir);
    if (newest !== null && newest !== current) {
      current = newest;
      offset = 0;
      pending = Buffer.alloc(0);
    }
    if (current !== null) {
      const chunk = await readFrom(current, offset);
      if (chunk.length > 0) {
        offset += chunk.length;
        pending = Buffer.concat([pending, chunk]);
        let nl = pending.indexOf(NL);
        while (nl !== -1) {
          const line = pending.subarray(0, nl).toString("utf8");
          pending = pending.subarray(nl + 1);
          if (line.length > 0) {
            res.write("data: " + line + NL + NL);
          }
          nl = pending.indexOf(NL);
        }
      }
    }
    await delay(POLL_MS);
  }
  res.end();
}

function sendJson(res: ServerResponse, status: number, payload: object): void {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(payload));
}

// Loop'u arka planda baslatir (await edilmez); bitince state.active sifirlanir.
function startLoop(ctx: RequestContext, model: string): void {
  ctx.state.active = true;
  const killSwitch = join(ctx.logsDir, "STOP");
  const clear = (): void => {
    ctx.state.active = false;
  };
  void rm(killSwitch, { force: true })
    .then(() =>
      runLoop({
        repoRoot: ctx.sandboxRepo,
        killSwitchPath: killSwitch,
        logDir: ctx.logsDir,
        model,
      }),
    )
    .then(clear, clear);
}

async function handle(req: IncomingMessage, res: ServerResponse, ctx: RequestContext): Promise<void> {
  const requestUrl = new URL(req.url ?? "/", "http://localhost");
  const path = requestUrl.pathname;
  const method = req.method ?? "GET";

  if (method === "GET" && (path === "/" || path === "/index.html")) {
    const html = await readFile(join(HERE, "index.html"), "utf8");
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(html);
    return;
  }
  if (method === "GET" && path === "/events") {
    await streamEvents(ctx.logsDir, res);
    return;
  }
  if (method === "GET" && path === "/status") {
    sendJson(res, 200, { running: ctx.state.active });
    return;
  }
  if (method === "POST" && path === "/start") {
    req.resume();
    if (ctx.state.active) {
      sendJson(res, 200, { running: true, already: true });
      return;
    }
    const model = resolveModel(requestUrl.searchParams.get("model") ?? undefined);
    startLoop(ctx, model);
    sendJson(res, 200, { running: true, model });
    return;
  }
  if (method === "POST" && path === "/stop") {
    req.resume();
    await writeFile(join(ctx.logsDir, "STOP"), "stop", "utf8");
    sendJson(res, 200, { stopping: true });
    return;
  }
  res.writeHead(404, { "content-type": "text/plain" });
  res.end("not found");
}

// Dashboard sunucusu — yalnizca 127.0.0.1. Loop'u baslat/durdur kontrolu icerir.
export async function startDashboard(options: DashboardOptions): Promise<DashboardServer> {
  const logsDir = options.logsDir ?? join(process.cwd(), "logs");
  const port = options.port ?? DEFAULT_PORT;
  const ctx: RequestContext = {
    logsDir,
    sandboxRepo: options.sandboxRepo,
    state: { active: false },
  };

  const server = createServer((req, res) => {
    handle(req, res, ctx).catch((err: unknown) => {
      if (!res.headersSent) {
        res.writeHead(500, { "content-type": "text/plain" });
      }
      res.end("error: " + (err instanceof Error ? err.message : String(err)));
    });
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, HOST, () => {
      resolve();
    });
  });

  const address = server.address();
  const actualPort = typeof address === "object" && address !== null ? address.port : port;

  return {
    port: actualPort,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.closeAllConnections();
        server.close((err) => {
          if (err) {
            reject(err);
          } else {
            resolve();
          }
        });
      }),
  };
}
