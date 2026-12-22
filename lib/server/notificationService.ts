import { adminDb, adminMessaging, AdminFieldValue } from "@/lib/firebase-admin";
import { diffCalendarDays, toValidDate } from "@/lib/domain/dates";
import { getEffectiveExpiryDate, type ExpiryProductLike } from "@/lib/domain/expiry";
import { HttpError } from "./http";

const NOTIFICATION_ICON = "/icon-192x192.png";

interface NotificationPreferencesLike {
  enabled?: boolean;
  notifyOnExpiryDays?: number;
  notifyOpenedProducts?: boolean;
  notifyLowStock?: boolean;
  preferredHour?: number;
}

interface ProductDocLike extends ExpiryProductLike {
  productName?: string;
}

export interface SendTestNotificationResult {
  successCount: number;
  failureCount: number;
  totalDevices: number;
}

export interface CronExpirationSummary {
  processedUsers: number;
  notificationsSent: number;
  notificationsFailed: number;
  skippedUsers: number;
  timestamp: string;
}

function getCurrentRomeHour(now: Date): number {
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Rome",
    hour: "numeric",
    hour12: false,
  }).format(now);
  const parsed = Number.parseInt(formatted, 10);
  return Number.isFinite(parsed) ? parsed % 24 : now.getHours();
}

function buildMulticastPayload(
  tokens: string[],
  title: string,
  body: string,
  url: string,
  vibrate: number[]
) {
  return {
    tokens,
    notification: { title, body },
    data: {
      url,
      timestamp: Date.now().toString(),
    },
    webpush: {
      fcmOptions: { link: url },
      notification: {
        icon: NOTIFICATION_ICON,
        badge: NOTIFICATION_ICON,
        vibrate,
      },
    },
    apns: {
      payload: {
        aps: {
          sound: "default",
        },
      },
    },
  };
}

async function cleanupInvalidFcmTokens(
  userId: string,
  tokens: string[],
  responses: Array<{ success: boolean; error?: { code?: string } }>
): Promise<void> {
  const invalidTokens: string[] = [];
  responses.forEach((resp, idx) => {
    if (!resp.success) {
      const code = resp.error?.code;
      if (
        code === "messaging/registration-token-not-registered" ||
        code === "messaging/invalid-registration-token"
      ) {
        const tok = tokens[idx];
        if (tok) invalidTokens.push(tok);
      }
    }
  });

  if (invalidTokens.length > 0) {
    await adminDb
      .collection("users")
      .doc(userId)
      .update({
        fcmTokens: AdminFieldValue.arrayRemove(...invalidTokens),
      });
  }
}

/**
 * Invia una notifica push di test a tutti i dispositivi registrati dell'utente autenticato.
 */
export async function sendTestNotificationToUser(
  userId: string,
  title?: string,
  message?: string
): Promise<SendTestNotificationResult> {
  const userDoc = await adminDb.collection("users").doc(userId).get();
  if (!userDoc.exists) {
    throw new HttpError(404, "USER_NOT_FOUND", "Utente non trovato.");
  }

  const userData = userDoc.data() || {};
  const tokens: string[] = Array.isArray(userData.fcmTokens)
    ? userData.fcmTokens.filter((t): t is string => typeof t === "string" && t.trim().length > 0)
    : [];

  if (tokens.length === 0) {
    throw new HttpError(
      400,
      "NO_FCM_TOKENS",
      "Nessun dispositivo registrato per le notifiche push. Abilita prima le notifiche su questo dispositivo."
    );
  }

  const notificationTitle = title?.trim() || "Notifica di Prova PantryAI";
  const notificationBody =
    message?.trim() || "Le notifiche push sul tuo dispositivo sono attive e funzionanti!";

  const response = await adminMessaging.sendEachForMulticast(
    buildMulticastPayload(tokens, notificationTitle, notificationBody, "/inventario", [
      100, 50, 100,
    ])
  );

  await cleanupInvalidFcmTokens(userId, tokens, response.responses);

  return {
    successCount: response.successCount,
    failureCount: response.failureCount,
    totalDevices: tokens.length,
  };
}

/**
 * Esegue il job schedulato di controllo scadenze / scorte esaurite.
 * - Usa cache per pantryId nella stessa esecuzione per evitare query duplicate
 * - Rispetta preferredHour e notifyLowStock
 * - Usa la logica canonica getEffectiveExpiryDate + diffCalendarDays
 * - Non restituisce mai email o userId nella risposta
 */
export async function runExpirationNotificationsCron(
  now: Date = new Date()
): Promise<CronExpirationSummary> {
  const usersSnap = await adminDb.collection("users").get();
  const pantryProductsCache = new Map<string, ProductDocLike[]>();
  const currentRomeHour = getCurrentRomeHour(now);

  let processedUsers = 0;
  let notificationsSent = 0;
  let notificationsFailed = 0;
  let skippedUsers = 0;

  const getCachedProducts = async (pantryId: string): Promise<ProductDocLike[]> => {
    const cached = pantryProductsCache.get(pantryId);
    if (cached) return cached;

    const prodSnap = await adminDb
      .collection("products")
      .where("productPantryId", "==", pantryId)
      .get();

    const list = prodSnap.docs.map((d) => d.data() as ProductDocLike);
    pantryProductsCache.set(pantryId, list);
    return list;
  };

  for (const uDoc of usersSnap.docs) {
    const uData = uDoc.data() || {};
    const userId = uDoc.id;
    const tokens: string[] = Array.isArray(uData.fcmTokens)
      ? uData.fcmTokens.filter((t): t is string => typeof t === "string" && t.trim().length > 0)
      : [];

    const prefs: NotificationPreferencesLike = {
      enabled: true,
      notifyOnExpiryDays: 2,
      notifyOpenedProducts: true,
      notifyLowStock: false,
      ...(uData.notificationPreferences || {}),
    };

    if (!prefs.enabled || tokens.length === 0) {
      skippedUsers++;
      continue;
    }

    // Rispetta preferredHour con finestra ±1h (compatibile con schedule 08:00 Europe/Rome e default 8/9)
    if (
      typeof prefs.preferredHour === "number" &&
      Number.isFinite(prefs.preferredHour) &&
      Math.abs(currentRomeHour - prefs.preferredHour) > 1
    ) {
      skippedUsers++;
      continue;
    }

    const pantryIds: string[] = Array.isArray(uData.userProfilePantryIds)
      ? uData.userProfilePantryIds.filter(
          (id): id is string => typeof id === "string" && id.trim().length > 0
        )
      : [];

    if (pantryIds.length === 0) {
      skippedUsers++;
      continue;
    }

    const maxDays =
      typeof prefs.notifyOnExpiryDays === "number" && prefs.notifyOnExpiryDays >= 0
        ? prefs.notifyOnExpiryDays
        : 2;

    const expiringLabels = new Set<string>();
    const lowStockLabels = new Set<string>();

    for (const pId of pantryIds) {
      const products = await getCachedProducts(pId);

      for (const p of products) {
        const name = (p.productName || "Prodotto").trim();
        const qty = p.productQuantity ?? 0;

        if (qty <= 0) {
          if (prefs.notifyLowStock) {
            lowStockLabels.add(name);
          }
          continue;
        }

        if (prefs.notifyLowStock && qty <= 1) {
          lowStockLabels.add(name);
        }

        const effectiveDate = prefs.notifyOpenedProducts
          ? getEffectiveExpiryDate(p)
          : p.isFrozen
          ? getEffectiveExpiryDate(p)
          : toValidDate(p.expiryDateProduct);

        if (!effectiveDate) continue;

        const daysLeft = diffCalendarDays(effectiveDate, now);
        if (daysLeft <= maxDays) {
          const suffix =
            daysLeft < 0 ? "(Scaduto)" : daysLeft === 0 ? "(Oggi!)" : `(tra ${daysLeft}g)`;
          expiringLabels.add(`${name} ${suffix}`);
        }
      }
    }

    const expiringItems = Array.from(expiringLabels);
    const lowStockItems = Array.from(lowStockLabels);

    if (expiringItems.length === 0 && lowStockItems.length === 0) {
      continue;
    }

    processedUsers++;

    let title: string;
    let body: string;
    if (expiringItems.length > 0) {
      title = `⚠️ ${expiringItems.length} alimenti in scadenza!`;
      body = `Controlla la dispensa: ${expiringItems.slice(0, 3).join(", ")}${
        expiringItems.length > 3 ? ` e altri ${expiringItems.length - 3}` : ""
      }.`;
      if (lowStockItems.length > 0) {
        body += ` Scorte basse: ${lowStockItems.slice(0, 2).join(", ")}.`;
      }
    } else {
      title = `📦 ${lowStockItems.length} prodotti in esaurimento`;
      body = `Da rifornire: ${lowStockItems.slice(0, 3).join(", ")}${
        lowStockItems.length > 3 ? ` e altri ${lowStockItems.length - 3}` : ""
      }.`;
    }

    try {
      const resp = await adminMessaging.sendEachForMulticast(
        buildMulticastPayload(tokens, title, body, "/inventario?filtro=scadenza", [200, 100, 200])
      );
      await cleanupInvalidFcmTokens(userId, tokens, resp.responses);
      notificationsSent++;
    } catch (err) {
      console.error("[CRON check-expirations] Errore invio notifica multicast:", err);
      notificationsFailed++;
    }
  }

  return {
    processedUsers,
    notificationsSent,
    notificationsFailed,
    skippedUsers,
    timestamp: now.toISOString(),
  };
}
