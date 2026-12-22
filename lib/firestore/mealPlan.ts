import { db } from "../firebase";
import {
  doc,
  getDoc,
  setDoc,
  runTransaction,
  serverTimestamp,
  deleteDoc,
} from "firebase/firestore";
import type {
  WeeklyMealPlan,
  MealSlotType,
  MealSlotItem,
} from "@/types/firestore/mealPlanType";
import { getIsoWeekInfo } from "@/lib/domain/dates";

/**
 * Calcola l'ID settimana ISO (es. "2026-W01") e gli estremi Lunedì-Domenica.
 */
export function getWeekInfo(baseDate: Date = new Date()) {
  return getIsoWeekInfo(baseDate);
}

/**
 * Recupera il piano pasti della settimana specificata per l'utente.
 */
export async function getWeeklyMealPlan(
  userId: string,
  weekId: string
): Promise<WeeklyMealPlan | null> {
  if (!userId || !weekId) return null;

  try {
    const planRef = doc(db, "users", userId, "mealPlans", weekId);
    const snap = await getDoc(planRef);
    if (!snap.exists()) return null;
    return snap.data() as WeeklyMealPlan;
  } catch (err) {
    console.warn("[getWeeklyMealPlan] Errore recupero piano pasti:", err);
    return null;
  }
}

/**
 * Assegna o elimina un pasto in uno slot della settimana usando runTransaction.
 */
export async function saveMealSlot(
  userId: string,
  weekId: string,
  dateStr: string,
  dayName: string,
  slotType: MealSlotType,
  item: MealSlotItem | null,
  startDate: string,
  endDate: string
): Promise<void> {
  if (!userId || !weekId || !dateStr) return;

  const planRef = doc(db, "users", userId, "mealPlans", weekId);

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(planRef);
    const planData: WeeklyMealPlan = snap.exists()
      ? (snap.data() as WeeklyMealPlan)
      : {
          weekId,
          userId,
          startDate,
          endDate,
          days: {},
        };

    const nextDays = { ...(planData.days || {}) };
    const existingDay = nextDays[dateStr] || {
      date: dateStr,
      dayName,
      slots: {
        colazione: null,
        pranzo: null,
        merenda: null,
        cena: null,
      },
    };

    nextDays[dateStr] = {
      ...existingDay,
      dayName: existingDay.dayName || dayName,
      slots: {
        ...existingDay.slots,
        [slotType]: item,
      },
    };

    tx.set(planRef, {
      ...planData,
      days: nextDays,
      updatedAt: serverTimestamp(),
      ...(snap.exists() ? {} : { createdAt: serverTimestamp() }),
    });
  });
}

/**
 * Salva un intero piano settimanale sostituendo interamente il documento (senza merge residui).
 */
export async function saveFullWeeklyMealPlan(
  userId: string,
  weekPlan: WeeklyMealPlan
): Promise<void> {
  if (!userId || !weekPlan.weekId) return;

  const planRef = doc(db, "users", userId, "mealPlans", weekPlan.weekId);
  await setDoc(planRef, {
    ...weekPlan,
    userId,
    updatedAt: serverTimestamp(),
  });
}

/**
 * Resetta tutti i pasti di una settimana.
 */
export async function clearWeeklyMealPlan(userId: string, weekId: string): Promise<void> {
  if (!userId || !weekId) return;

  const planRef = doc(db, "users", userId, "mealPlans", weekId);
  await deleteDoc(planRef);
}
