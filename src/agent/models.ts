// Dashboard'dan secilebilen modeller. Sunucu, istemciden gelen secimi bu
// allowlist'e gore dogrular; tanimsiz/gecersiz anahtar DEFAULT_MODEL'e duser.
// Boylece istemci SDK'ya keyfi bir model string'i enjekte edemez.
const HAIKU = "claude-haiku-4-5-20251001";

export const MODELS: Record<string, string> = {
  haiku: HAIKU,
  sonnet: "claude-sonnet-4-6",
  opus: "claude-opus-4-7",
};

export const DEFAULT_MODEL = HAIKU;

// Istemci anahtarini (haiku/sonnet/opus) guvenli bir model id'sine cevirir.
export function resolveModel(key: string | undefined): string {
  const id = key === undefined ? undefined : MODELS[key];
  return id ?? DEFAULT_MODEL;
}
