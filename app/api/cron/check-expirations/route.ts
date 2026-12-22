import { NextRequest } from "next/server";
import { apiError, apiOk } from "@/lib/server/http";
import { runExpirationNotificationsCron } from "@/lib/server/notificationService";

export const dynamic = "force-dynamic";

/**
 * Endpoint schedulato (fail-closed) per il controllo scadenze / scorte basse.
 * Richiede obbligatoriamente `Authorization: Bearer <CRON_SECRET>`.
 */
export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return apiError(401, "UNAUTHORIZED", "Non autorizzato.");
  }

  try {
    const summary = await runExpirationNotificationsCron();
    return apiOk(summary);
  } catch (err) {
    console.error("[CRON check-expirations] Errore esecuzione:", err);
    return apiError(500, "CRON_EXECUTION_ERROR", "Errore durante l'esecuzione del cron scadenze.");
  }
}
