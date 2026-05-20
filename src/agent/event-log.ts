import { appendFile, mkdir } from "node:fs/promises";
import { join } from "node:path";

const LF = String.fromCharCode(10);

export interface EventLog {
  readonly path: string;
  write(type: string, payload: Record<string, unknown>): Promise<void>;
}

// Seansin her olayini JSON-lines olarak diske yazar (ts + type + payload).
// Asama 4 dashboard'u bu dosyayi tail ederek canli akisi gosterecek.
export async function createEventLog(logDir: string): Promise<EventLog> {
  await mkdir(logDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const path = join(logDir, `session-${stamp}.jsonl`);

  return {
    path,
    async write(type, payload) {
      const event = { ...payload, ts: new Date().toISOString(), type };
      await appendFile(path, JSON.stringify(event) + LF, "utf8");
    },
  };
}
