import { HttpError } from "./http";

export interface LiveSessionTokenResponse {
  wsUrl: string;
  token: string;
  model: string;
  expiresAt: string;
}

const AUTH_TOKENS_ENDPOINT = "https://generativelanguage.googleapis.com/v1alpha/auth_tokens";
const CONSTRAINED_WS_BASE =
  "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained";

/**
 * Richiede un Ephemeral Token a breve durata per Gemini Live API (uses: 1, expire: +30m,
 * newSessionExpire: +2m) evitando di esporre GEMINI_API_KEY a browser o iOS.
 */
export async function createGeminiLiveSessionToken(uid: string): Promise<LiveSessionTokenResponse> {
  if (!uid) {
    throw new HttpError(401, "UNAUTHORIZED", "Utente non autenticato.");
  }

  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    throw new HttpError(
      500,
      "LIVE_CONFIG_MISSING",
      "Chiave GEMINI_API_KEY non configurata lato server."
    );
  }

  const liveModel = process.env.GEMINI_LIVE_MODEL || "gemini-3.8-live";
  const modelResource = liveModel.startsWith("models/") ? liveModel : `models/${liveModel}`;

  const now = Date.now();
  const expireTime = new Date(now + 30 * 60 * 1000).toISOString();
  const newSessionExpireTime = new Date(now + 2 * 60 * 1000).toISOString();

  let response: Response;
  try {
    response = await fetch(AUTH_TOKENS_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        uses: 1,
        expireTime,
        newSessionExpireTime,
        bidiGenerateContentSetup: {
          model: modelResource,
        },
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (err) {
    console.error("[LiveTokenService] Errore richiesta ephemeral token:", err);
    throw new HttpError(
      502,
      "LIVE_TOKEN_NETWORK_ERROR",
      "Impossibile contattare il servizio di autenticazione Gemini Live."
    );
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    console.error(
      `[LiveTokenService] Risposta non OK (${response.status}) da auth_tokens:`,
      errText.slice(0, 300)
    );
    throw new HttpError(
      502,
      "LIVE_TOKEN_ERROR",
      "Impossibile generare un token effimero per la sessione Live."
    );
  }

  const payload = (await response.json()) as { name?: unknown };
  const token = typeof payload.name === "string" ? payload.name.trim() : "";
  if (!token) {
    throw new HttpError(
      502,
      "LIVE_TOKEN_EMPTY",
      "Risposta del servizio Ephemeral Token priva del campo 'name'."
    );
  }

  const wsUrl = `${CONSTRAINED_WS_BASE}?access_token=${encodeURIComponent(token)}`;

  return {
    wsUrl,
    token,
    model: liveModel,
    expiresAt: expireTime,
  };
}
