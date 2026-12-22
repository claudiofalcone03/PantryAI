import { adminDb } from "@/lib/firebase-admin";
import { diffCalendarDays, formatLocalISODate, toValidDate } from "@/lib/domain/dates";
import { getEffectiveExpiryDate, type ExpiryProductLike } from "@/lib/domain/expiry";
import { DIETARY_REGIMES_INFO, type DietaryRegime } from "@/types/firestore/userMemoryType";
import type { ResolvedMcpUser } from "../auth";

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface McpToolExecutionResult {
  text: string;
  isError?: boolean;
}

export const BATCH_CHUNK_SIZE = 450;

/**
 * Risolve la dispensa target verificando rigorosamente l'appartenenza in user.pantryIds.
 */
export function resolvePantryId(user: ResolvedMcpUser, requestedPantryId?: string): string {
  if (requestedPantryId && requestedPantryId.trim()) {
    const id = requestedPantryId.trim();
    if (!user.pantryIds.includes(id)) {
      throw new Error(`Non hai accesso alla dispensa specificata: ${id}`);
    }
    return id;
  }
  if (!user.currentPantryId) {
    throw new Error("Nessuna dispensa selezionata o associata al tuo account.");
  }
  if (user.pantryIds.length > 0 && !user.pantryIds.includes(user.currentPantryId)) {
    throw new Error("La dispensa attiva corrente non è accessibile.");
  }
  return user.currentPantryId;
}

/**
 * Parsa in modo sicuro una data YYYY-MM-DD a mezzogiorno locale evitando shift UTC.
 */
export function parseIsoDateSafe(raw: unknown): Date {
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
    throw new Error(`Formato data non valido: '${String(raw)}'. Usare YYYY-MM-DD.`);
  }
  const parsed = toValidDate(raw.trim());
  if (!parsed) {
    throw new Error(`Data di calendario non valida: '${raw}'.`);
  }
  return parsed;
}

export function formatAdminTimestamp(val: unknown): string | null {
  const d = toValidDate(val);
  return d ? formatLocalISODate(d) : null;
}

export function getEffectiveDaysLeft(data: ExpiryProductLike, now: Date = new Date()): number | null {
  const eff = getEffectiveExpiryDate(data);
  return eff ? diffCalendarDays(eff, now) : null;
}

export async function assertProductAccess(productId: string, user: ResolvedMcpUser) {
  const cleanId = String(productId || "").trim();
  if (!cleanId) throw new Error("ID prodotto obbligatorio.");

  const ref = adminDb.collection("products").doc(cleanId);
  const snap = await ref.get();
  if (!snap.exists) throw new Error(`Prodotto non trovato con ID: ${cleanId}`);

  const data = snap.data() || {};
  if (!user.pantryIds.includes(data.productPantryId)) {
    throw new Error("Non hai i permessi per accedere a questo prodotto.");
  }

  return { ref, snap, data };
}

export async function assertShoppingItemAccess(itemId: string, user: ResolvedMcpUser) {
  const cleanId = String(itemId || "").trim();
  if (!cleanId) throw new Error("ID articolo lista spesa obbligatorio.");

  const ref = adminDb.collection("shoppingListItems").doc(cleanId);
  const snap = await ref.get();
  if (!snap.exists) throw new Error(`Articolo spesa non trovato con ID: ${cleanId}`);

  const data = snap.data() || {};
  if (!user.pantryIds.includes(data.listItemPantryId)) {
    throw new Error("Non hai i permessi per accedere a questo articolo.");
  }

  return { ref, snap, data };
}

export async function commitAdminBatchOps(
  ops: Array<(batch: FirebaseFirestore.WriteBatch) => void>
): Promise<void> {
  for (let i = 0; i < ops.length; i += BATCH_CHUNK_SIZE) {
    const batch = adminDb.batch();
    for (const apply of ops.slice(i, i + BATCH_CHUNK_SIZE)) {
      apply(batch);
    }
    await batch.commit();
  }
}

/**
 * Carica lato server (Admin SDK) preferenze dietetiche, allergie e principi atomici attivi
 * dell'utente MCP per garantirne la propagazione a tutti i tool culinari.
 */
export async function loadUserDietaryContext(userId: string): Promise<string> {
  if (!userId) return "";
  try {
    const [userSnap, factsSnap] = await Promise.all([
      adminDb.collection("users").doc(userId).get(),
      adminDb.collection("users").doc(userId).collection("memoryFacts").get(),
    ]);

    const lines: string[] = [];
    const dietPrefs = userSnap.exists ? userSnap.data()?.dietaryPreferences : null;

    if (dietPrefs) {
      const regimeKey = (dietPrefs.primaryRegime as DietaryRegime) || "mediterranean";
      const regimeInfo = DIETARY_REGIMES_INFO[regimeKey] || DIETARY_REGIMES_INFO.mediterranean;
      lines.push(`- Regime Alimentare Primario: ${regimeInfo.label} (${regimeInfo.description})`);

      if (Array.isArray(dietPrefs.allergies) && dietPrefs.allergies.length > 0) {
        lines.push(
          `- ALLERGIE ED INTOLLERANZE SEGNALATE (OBBLIGATORIO EVITARE): ${dietPrefs.allergies.join(", ")}`
        );
      }

      if (typeof dietPrefs.customNotes === "string" && dietPrefs.customNotes.trim()) {
        lines.push(`- Note personali sulla dieta: "${dietPrefs.customNotes.trim()}"`);
      }
    }

    const activeFacts = factsSnap.docs
      .map((d) => d.data())
      .filter((f) => f && f.isActive !== false && typeof f.text === "string" && f.text.trim());

    if (activeFacts.length > 0) {
      lines.push("\nPRINCIPI ATOMICI MEMORIZZATI SULL'UTENTE:");
      for (const fact of activeFacts) {
        lines.push(`• [${String(fact.category || "other").toUpperCase()}] ${fact.text.trim()}`);
      }
    }

    if (lines.length === 0) return "";
    return `\n--- PREFERENZE ALIMENTARI & MEMORIA PERSONALE UTENTE ---\n${lines.join("\n")}\nIMPORTANTE: Rispetta RIGOROSAMENTE allergie, regime alimentare e gusti memorizzati.\n`;
  } catch (err) {
    console.warn("[MCP Helpers] Avviso caricamento contesto dietetico:", err);
    return "";
  }
}
