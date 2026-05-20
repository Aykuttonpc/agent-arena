import { query } from "@anthropic-ai/claude-agent-sdk";
import { createCage } from "../cage/safe-commands.ts";
import { CAGE_TOOL_NAMES, createCageMcpServer } from "./cage-tools.ts";

const DEFAULT_MODEL = "claude-haiku-4-5-20251001";
const DEFAULT_MAX_TURNS = 20;
const DEFAULT_MAX_BUDGET_USD = 0.5;

const DEFAULT_TASK = "Depoyu incele ve seçeceğin küçük, güvenli bir iyileştirme yap.";

// Tam ozel sistem promptu (claude_code preset'i DEGIL) - ajana yalnizca kafes
// araclarina sahip oldugunu net soyler; yoksa varsayilan prompt onu yaniltabilir.
const SYSTEM_PROMPT = `Sen izole bir sandbox git deposunda çalışan otonom bir kodlama ajanısın.

Tek yeteneğin "kafes" araçları: depo dosyalarını listelemek ve okumak, mevcut branch'i ve son commit'leri görmek, branch oluşturmak ve bir branch'e dosya commit'lemek. Shell'in yok, doğrudan dosya erişimin yok, başka hiçbir aracın yok.

Tam olarak tek bir görev yap:
1. Depoyu incele (dosyaları listele, ilgili olanları oku, son commit'lere bak).
2. TEK küçük, güvenli bir iyileştirmeye karar ver.
3. Çalışman için bir branch oluştur.
4. Değişikliğini o branch'e commit'le.

Kurallar:
- Tam olarak bir branch ve bir commit yap, sonra dur.
- main veya master'a commit tasarım gereği engellidir; yalnızca kendi branch'ine commit'le.
- Bir araç ret bildirirse yaklaşımını uyarla; yasak bir eylemi tekrarlama.
- Bitince ne değiştirdiğini tek cümleyle özetle.

Tüm yanıtların ve commit mesajların Türkçe olmalı.`;

export interface SingleTurnOptions {
  repoRoot: string;
  task?: string;
  model?: string;
  maxTurns?: number;
  maxBudgetUsd?: number;
}

export interface SingleTurnResult {
  outcome: "success" | "error";
  resultSubtype: string;
  finalText: string;
  toolsUsed: string[];
  numTurns: number;
  costUsd: number;
}

// Tek bir gorev icin kafes-kilitli ajani calistirir: oku -> oner -> agent/* commit.
export async function runSingleTurn(options: SingleTurnOptions): Promise<SingleTurnResult> {
  const cageServer = createCageMcpServer(createCage(options.repoRoot));
  const toolsUsed: string[] = [];

  const result: SingleTurnResult = {
    outcome: "error",
    resultSubtype: "no_result",
    finalText: "",
    toolsUsed,
    numTurns: 0,
    costUsd: 0,
  };

  for await (const message of query({
    prompt: options.task ?? DEFAULT_TASK,
    options: {
      systemPrompt: SYSTEM_PROMPT,
      settingSources: [],
      tools: [],
      mcpServers: { cage: cageServer },
      allowedTools: CAGE_TOOL_NAMES,
      permissionMode: "dontAsk",
      persistSession: false,
      model: options.model ?? DEFAULT_MODEL,
      maxTurns: options.maxTurns ?? DEFAULT_MAX_TURNS,
      maxBudgetUsd: options.maxBudgetUsd ?? DEFAULT_MAX_BUDGET_USD,
    },
  })) {
    if (message.type === "assistant") {
      for (const block of message.message.content) {
        if (block.type === "tool_use") {
          toolsUsed.push(block.name);
        }
      }
    } else if (message.type === "result") {
      result.resultSubtype = message.subtype;
      result.outcome = message.subtype === "success" ? "success" : "error";
      if (message.subtype === "success") {
        result.finalText = message.result;
        result.numTurns = message.num_turns;
        result.costUsd = message.total_cost_usd;
      }
    }
  }

  return result;
}
