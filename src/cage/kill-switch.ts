import { existsSync } from "node:fs";

export type KillTrigger = "signal" | "sentinel-file";

export interface KillSwitch {
  isTriggered(): boolean;
  reason(): KillTrigger | null;
  dispose(): void;
}

// Sistemi durdurmanin iki yolu: sentinel dosyasinin olusturulmasi (out-of-band, tek
// komut, container'da mounted volume'dan bile calisir) veya SIGINT/SIGTERM.
// Ikisi de ayni "dur" durumunu tetikler.
export function createKillSwitch(sentinelPath: string): KillSwitch {
  let signalTriggered = false;

  const onSignal = (): void => {
    signalTriggered = true;
  };
  process.once("SIGINT", onSignal);
  process.once("SIGTERM", onSignal);

  return {
    isTriggered(): boolean {
      return signalTriggered || existsSync(sentinelPath);
    },
    reason(): KillTrigger | null {
      if (signalTriggered) {
        return "signal";
      }
      return existsSync(sentinelPath) ? "sentinel-file" : null;
    },
    dispose(): void {
      process.removeListener("SIGINT", onSignal);
      process.removeListener("SIGTERM", onSignal);
    },
  };
}
