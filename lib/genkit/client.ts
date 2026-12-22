// Carica variabili d'ambiente se eseguito al di fuori di Next.js (es. Genkit CLI, tsx, worker)
if (typeof process !== "undefined" && typeof (process as any).loadEnvFile === "function") {
  try {
    (process as any).loadEnvFile(".env.local");
  } catch {
    try {
      (process as any).loadEnvFile(".env");
    } catch {
      // Ignora se i file env non sono presenti nel filesystem
    }
  }
}

import { genkit } from "genkit";
import { googleAI } from "@genkit-ai/google-genai";

export const DEFAULT_GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.1-flash-lite";
export const FALLBACK_GEMINI_MODEL = "gemini-3.8-flash";
const DEFAULT_TIMEOUT_MS = 25_000;
const DEFAULT_MAX_OUTPUT_TOKENS = 4096;

const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;

export const ai = genkit({
  plugins: [googleAI(apiKey ? { apiKey } : undefined)],
  model: googleAI.model(DEFAULT_GEMINI_MODEL),
});

/**
 * Configurazione thinking corretta per famiglia di modello:
 * - gemini-3* -> { thinkingLevel: "MINIMAL" } (mai thinkingBudget: 0)
 * - gemini-2.5* (o altri) -> { thinkingBudget: 0 }
 */
export function getThinkingConfig(
  modelName: string
): { thinkingLevel: "MINIMAL" } | { thinkingBudget: 0 } {
  const normalized = (modelName || "").toLowerCase();
  if (normalized.includes("gemini-3")) {
    return { thinkingLevel: "MINIMAL" };
  }
  return { thinkingBudget: 0 };
}

/**
 * Rileva errori transitori idonei a retry/fallback (429, 500, 503, 504, overload, timeout).
 */
export function isRetryableAiError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as Record<string, unknown>;
  const status = String(e.status || "").toUpperCase();
  const code = e.code;
  const name = String(e.name || "");
  const message = `${String(e.message || "")} ${String(e.originalMessage || "")}`.toLowerCase();

  return (
    name === "AbortError" ||
    name === "TimeoutError" ||
    status === "UNAVAILABLE" ||
    status === "RESOURCE_EXHAUSTED" ||
    status === "DEADLINE_EXCEEDED" ||
    status === "INTERNAL" ||
    code === 429 ||
    code === 500 ||
    code === 503 ||
    code === 504 ||
    code === "429" ||
    code === "500" ||
    code === "503" ||
    code === "504" ||
    message.includes("429") ||
    message.includes("resource_exhausted") ||
    message.includes("500") ||
    message.includes("503") ||
    message.includes("504") ||
    message.includes("unavailable") ||
    message.includes("high demand") ||
    message.includes("overloaded") ||
    message.includes("timeout") ||
    message.includes("timed out")
  );
}

export interface SafeAiGenerateOptions {
  json?: boolean;
  timeoutMs?: number;
  maxOutputTokens?: number;
  primaryModel?: string;
  fallbackModel?: string;
  disableThinking?: boolean;
  /** Iniezione dipendenza opzionale per test deterministici */
  generateFn?: (params: Record<string, unknown>) => Promise<{ text: string; [k: string]: unknown }>;
}

/**
 * Wrapper resiliente unificato per tutti i flussi Genkit:
 * - Usa output: { format: "json" } (mai config.responseMimeType, sovrascritto da @genkit-ai/google-genai@1.39+)
 * - Applica thinkingConfig compatibile con Gemini 3 / Gemini 2.5
 * - Imposta AbortSignal.timeout e maxOutputTokens
 * - Esegue fallback automatico su errore 429/5xx/timeout, saltando il retry se primario === fallback
 */
export async function safeAiGenerate(
  params: Record<string, unknown> | string,
  options: SafeAiGenerateOptions = {}
): Promise<{ text: string; [k: string]: unknown }> {
  const baseParams: Record<string, unknown> =
    typeof params === "string" ? { prompt: params } : { ...params };

  const primaryModel = options.primaryModel || DEFAULT_GEMINI_MODEL;
  const fallbackModel = options.fallbackModel || FALLBACK_GEMINI_MODEL;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxOutputTokens = options.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS;
  const execute = options.generateFn ?? ((p) => ai.generate(p as any) as any);

  const buildRequest = (targetModel: string): Record<string, unknown> => {
    const rawConfig =
      baseParams.config && typeof baseParams.config === "object"
        ? { ...(baseParams.config as Record<string, unknown>) }
        : {};

    // Rimuove eventuale responseMimeType legacy (sovrascritto a undefined dall'SDK 1.39+)
    delete rawConfig.responseMimeType;

    const mergedConfig: Record<string, unknown> = {
      maxOutputTokens,
      ...rawConfig,
    };

    if (options.disableThinking !== false && !mergedConfig.thinkingConfig) {
      mergedConfig.thinkingConfig = getThinkingConfig(targetModel);
    }

    const req: Record<string, unknown> = {
      ...baseParams,
      model: googleAI.model(targetModel),
      config: mergedConfig,
      abortSignal: baseParams.abortSignal ?? AbortSignal.timeout(timeoutMs),
    };

    if (options.json) {
      req.output = { format: "json" };
    }

    return req;
  };

  try {
    return await execute(buildRequest(primaryModel));
  } catch (err) {
    if (isRetryableAiError(err) && primaryModel !== fallbackModel) {
      console.warn(
        `[safeAiGenerate] Modello primario (${primaryModel}) non disponibile/timeout. Fallback automatico su ${fallbackModel}...`
      );
      const fallbackReq = buildRequest(fallbackModel);
      // Fresh timeout signal for the retry attempt
      fallbackReq.abortSignal = AbortSignal.timeout(timeoutMs);
      return await execute(fallbackReq);
    }
    throw err;
  }
}
