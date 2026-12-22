import { db } from "../firebase";
import {
  doc,
  getDoc,
  setDoc,
  collection,
  getDocs,
  updateDoc,
  writeBatch,
  runTransaction,
  query,
  orderBy,
  serverTimestamp,
  increment,
} from "firebase/firestore";
import type {
  UserDietaryPreferences,
  AtomicMemoryPrinciple,
  DietaryRegime,
  MemoryCategory,
} from "@/types/firestore/userMemoryType";
import { DIETARY_REGIMES_INFO } from "@/types/firestore/userMemoryType";

export const DEFAULT_DIETARY_PREFERENCES: UserDietaryPreferences = {
  primaryRegime: "mediterranean",
  allergies: [],
  customNotes: "",
};

// Pre-filtro leggero per evitare chiamate LLM su saluti, comandi inventario o domande banali
const MEMORY_SIGNAL_REGEX =
  /\b(odio|adoro|amo|preferisc|non\s+mangio|non\s+gradisc|non\s+sopporto|mi\s+piac|non\s+mi\s+piac|allergi|intolleran|celiac|glutine|lattosio|vegan|vegetarian|pescetarian|keto|chetogenic|dieta|regime|cucino\s+per|bambin|figli|senza\s+sale|piccant|sotto\s+i\s+\d+\s+min|rapidi|veloci|poco\s+tempo|sempre|mai|evito|rinuncio)\b/i;

export async function getDietaryPreferences(userId: string): Promise<UserDietaryPreferences> {
  if (!userId) return DEFAULT_DIETARY_PREFERENCES;

  try {
    const userRef = doc(db, "users", userId);
    const snap = await getDoc(userRef);
    if (!snap.exists()) return DEFAULT_DIETARY_PREFERENCES;

    const data = snap.data();
    if (data.dietaryPreferences) {
      return {
        primaryRegime: data.dietaryPreferences.primaryRegime || "mediterranean",
        allergies: Array.isArray(data.dietaryPreferences.allergies)
          ? data.dietaryPreferences.allergies
          : [],
        customNotes: data.dietaryPreferences.customNotes || "",
        updatedAt: data.dietaryPreferences.updatedAt,
      };
    }
    return DEFAULT_DIETARY_PREFERENCES;
  } catch (err) {
    console.error("[userMemory] Errore recupero preferenze dietetiche:", err);
    return DEFAULT_DIETARY_PREFERENCES;
  }
}

export async function saveDietaryPreferences(
  userId: string,
  prefs: Partial<UserDietaryPreferences>
): Promise<void> {
  if (!userId) return;

  try {
    const userRef = doc(db, "users", userId);
    const existing = await getDietaryPreferences(userId);
    const updated: UserDietaryPreferences = {
      primaryRegime: prefs.primaryRegime || existing.primaryRegime,
      allergies: Array.isArray(prefs.allergies) ? prefs.allergies : existing.allergies,
      customNotes:
        prefs.customNotes !== undefined ? prefs.customNotes : existing.customNotes || "",
    };

    await setDoc(
      userRef,
      {
        dietaryPreferences: {
          ...updated,
          updatedAt: serverTimestamp(),
        },
      },
      { merge: true }
    );
  } catch (err) {
    console.error("[userMemory] Errore salvataggio preferenze dietetiche:", err);
    throw err;
  }
}

export async function getMemoryFacts(
  userId: string,
  onlyActive = false
): Promise<AtomicMemoryPrinciple[]> {
  if (!userId) return [];

  try {
    const subColRef = collection(db, "users", userId, "memoryFacts");
    const q = query(subColRef, orderBy("createdAt", "desc"));
    const snap = await getDocs(q);

    let list: AtomicMemoryPrinciple[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        text: data.text || "",
        category: (data.category as MemoryCategory) || "other",
        source: data.source === "user" ? "user" : "learned",
        isActive: data.isActive !== false,
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      };
    });

    if (onlyActive) {
      list = list.filter((item) => item.isActive);
    }

    return list;
  } catch (err) {
    console.error("[userMemory] Errore recupero memory facts:", err);
    return [];
  }
}

/**
 * Inserisce un principio atomico e incrementa memoryFactsCount in modo atomico via writeBatch.
 */
export async function addMemoryFact(
  userId: string,
  fact: {
    text: string;
    category: MemoryCategory;
    source?: "learned" | "user";
    isActive?: boolean;
  }
): Promise<AtomicMemoryPrinciple> {
  if (!userId) throw new Error("ID utente obbligatorio.");
  if (!fact.text || !fact.text.trim()) throw new Error("Il testo del principio è obbligatorio.");

  const factRef = doc(collection(db, "users", userId, "memoryFacts"));
  const userRef = doc(db, "users", userId);
  const now = serverTimestamp();
  const cleanText = fact.text.trim();
  const category = fact.category || "other";
  const source = fact.source || "user";
  const isActive = fact.isActive !== false;

  const batch = writeBatch(db);
  batch.set(factRef, {
    text: cleanText,
    category,
    source,
    isActive,
    createdAt: now,
    updatedAt: now,
  });
  batch.set(userRef, { memoryFactsCount: increment(1) }, { merge: true });
  await batch.commit();

  return {
    id: factRef.id,
    text: cleanText,
    category,
    source,
    isActive,
  };
}

export async function updateMemoryFact(
  userId: string,
  factId: string,
  updates: Partial<Pick<AtomicMemoryPrinciple, "text" | "category" | "isActive">>
): Promise<void> {
  if (!userId || !factId) return;

  const factRef = doc(db, "users", userId, "memoryFacts", factId);
  const dataToUpdate: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (updates.text !== undefined) dataToUpdate.text = updates.text.trim();
  if (updates.category !== undefined) dataToUpdate.category = updates.category;
  if (updates.isActive !== undefined) dataToUpdate.isActive = Boolean(updates.isActive);

  await updateDoc(factRef, dataToUpdate);
}

export async function toggleMemoryFact(
  userId: string,
  factId: string,
  isActive: boolean
): Promise<void> {
  return updateMemoryFact(userId, factId, { isActive });
}

/**
 * Elimina un principio atomico in transazione verificandone l'esistenza prima di decrementare memoryFactsCount.
 */
export async function deleteMemoryFact(userId: string, factId: string): Promise<void> {
  if (!userId || !factId) return;

  const factRef = doc(db, "users", userId, "memoryFacts", factId);
  const userRef = doc(db, "users", userId);

  await runTransaction(db, async (tx) => {
    const factSnap = await tx.get(factRef);
    if (!factSnap.exists()) return;

    const userSnap = await tx.get(userRef);
    tx.delete(factRef);
    if (userSnap.exists()) {
      const currentCount = Number(userSnap.data()?.memoryFactsCount ?? 0);
      tx.update(userRef, {
        memoryFactsCount: Math.max(0, currentCount - 1),
      });
    }
  });
}

export function formatUserDietAndMemoryContext(
  dietPrefs?: UserDietaryPreferences | null,
  activeFacts: AtomicMemoryPrinciple[] = []
): string {
  const lines: string[] = [];

  if (dietPrefs) {
    const regimeInfo =
      DIETARY_REGIMES_INFO[dietPrefs.primaryRegime as DietaryRegime] ||
      DIETARY_REGIMES_INFO.mediterranean;
    lines.push(`- Regime Alimentare Primario: ${regimeInfo.label} (${regimeInfo.description})`);

    if (dietPrefs.allergies && dietPrefs.allergies.length > 0) {
      lines.push(
        `- ALLERGIE ED INTOLLERANZE SEGNALATE (OBBLIGATORIO EVITARE): ${dietPrefs.allergies.join(", ")}`
      );
    }

    if (dietPrefs.customNotes && dietPrefs.customNotes.trim()) {
      lines.push(`- Note personali sulla dieta: "${dietPrefs.customNotes.trim()}"`);
    }
  }

  if (activeFacts && activeFacts.length > 0) {
    lines.push(
      "\nPRINCIPI ATOMICI MEMORIZZATI SULL'UTENTE (PREFERENZE, GUSTI E ABITUDINI PERSONALI):"
    );
    activeFacts.forEach((fact) => {
      lines.push(`• [${fact.category.toUpperCase()}] ${fact.text}`);
    });
  }

  if (lines.length === 0) return "";

  return `\n--- PREFERENZE ALIMENTARI & MEMORIA PERSONALE UTENTE ---\n${lines.join("\n")}\nIMPORTANTE: Rispetta RIGOROSAMENTE le allergie, il regime alimentare e i gusti memorizzati in ogni ricetta, suggerimento o risposta! Se un ingrediente contrasta con una regola, non usarlo o proponi esplicitamente un'alternativa conforme.\n`;
}

export async function learnMemoryFromUserMessage(
  userId: string,
  userMessage: string
): Promise<AtomicMemoryPrinciple[]> {
  if (!userId || !userMessage) return [];
  const trimmed = userMessage.trim();
  if (trimmed.length < 12) return [];

  // Pre-filtro leggero: evita chiamate LLM su messaggi senza segnali di preferenza/vincolo
  if (!MEMORY_SIGNAL_REGEX.test(trimmed)) {
    return [];
  }

  try {
    const existing = await getMemoryFacts(userId);
    const existingTexts = existing.map((e) => e.text);

    const { detectMemoryPrinciples } = await import("@/lib/genkit/genkit");
    const detected = await detectMemoryPrinciples(trimmed, existingTexts);

    if (!detected || detected.length === 0) return [];

    const newlySaved: AtomicMemoryPrinciple[] = [];
    for (const fact of detected) {
      const isDuplicate = existingTexts.some(
        (t) =>
          t.toLowerCase().includes(fact.text.toLowerCase()) ||
          fact.text.toLowerCase().includes(t.toLowerCase())
      );
      if (!isDuplicate) {
        const saved = await addMemoryFact(userId, {
          text: fact.text,
          category: fact.category,
          source: "learned",
          isActive: true,
        });
        newlySaved.push(saved);
        existingTexts.push(saved.text);
      }
    }

    return newlySaved;
  } catch (err) {
    console.warn("[userMemory] Errore apprendimento silenzioso:", err);
    return [];
  }
}
