import { adminDb } from "@/lib/firebase-admin";
import { FieldValue } from "firebase-admin/firestore";
import { getIsoWeekInfo } from "@/lib/domain/dates";
import type { ResolvedMcpUser } from "../auth";
import { parseIsoDateSafe, type McpToolDefinition } from "./helpers";

const VALID_SLOTS = new Set(["colazione", "pranzo", "merenda", "cena"]);

export const MEAL_PLAN_TOOLS: McpToolDefinition[] = [
  {
    name: "meal_plan_get_weekly",
    description:
      "Recupera il piano pasti completo per la settimana corrente o una specifica settimana ISO (es. 2026-W41).",
    inputSchema: {
      type: "object",
      properties: {
        week_id: { type: "string" },
      },
    },
  },
  {
    name: "meal_plan_set_slot",
    description: "Assegna o aggiorna un pasto in uno slot del piano pasti settimanale.",
    inputSchema: {
      type: "object",
      properties: {
        week_id: { type: "string" },
        date: { type: "string", description: "YYYY-MM-DD" },
        slot_type: { type: "string", enum: ["colazione", "pranzo", "merenda", "cena"] },
        recipe_title: { type: "string" },
        recipe_id: { type: "string" },
        recipe_is_anti_waste: { type: "boolean" },
        recipe_prep_time_minutes: { type: "number" },
        servings: { type: "number" },
        notes: { type: "string" },
        is_cooked: { type: "boolean" },
      },
      required: ["date", "slot_type", "recipe_title"],
    },
  },
  {
    name: "meal_plan_remove_slot",
    description: "Rimuove il pasto pianificato in uno slot specifico.",
    inputSchema: {
      type: "object",
      properties: {
        week_id: { type: "string" },
        date: { type: "string", description: "YYYY-MM-DD" },
        slot_type: { type: "string", enum: ["colazione", "pranzo", "merenda", "cena"] },
      },
      required: ["date", "slot_type"],
    },
  },
  {
    name: "meal_plan_clear_week",
    description: "Svuota completamente il piano pasti di una determinata settimana ISO.",
    inputSchema: {
      type: "object",
      properties: {
        week_id: { type: "string" },
      },
    },
  },
];

const DAY_NAMES_IT = [
  "Domenica",
  "Lunedì",
  "Martedì",
  "Mercoledì",
  "Giovedì",
  "Venerdì",
  "Sabato",
];

export async function handleMealPlanTool(
  toolName: string,
  args: Record<string, any>,
  user: ResolvedMcpUser
): Promise<{ text: string } | null> {
  switch (toolName) {
    case "meal_plan_get_weekly": {
      const weekInfo = getIsoWeekInfo();
      const weekId =
        typeof args.week_id === "string" && args.week_id.trim()
          ? args.week_id.trim()
          : weekInfo.weekId;

      const snap = await adminDb
        .collection("users")
        .doc(user.userId)
        .collection("mealPlans")
        .doc(weekId)
        .get();

      return {
        text: JSON.stringify(
          { weekId, exists: snap.exists, plan: snap.exists ? snap.data() : null },
          null,
          2
        ),
      };
    }

    case "meal_plan_set_slot": {
      const dateObj = parseIsoDateSafe(args.date);
      const dateStr = String(args.date).trim();
      const slotType = String(args.slot_type || "").trim();
      if (!VALID_SLOTS.has(slotType)) {
        throw new Error(`Slot non valido: '${slotType}'.`);
      }
      const recipeTitle = String(args.recipe_title || "").trim();
      if (!recipeTitle) throw new Error("recipe_title obbligatorio.");

      const weekInfo = getIsoWeekInfo(dateObj);
      const weekId =
        typeof args.week_id === "string" && args.week_id.trim()
          ? args.week_id.trim()
          : weekInfo.weekId;

      const planRef = adminDb
        .collection("users")
        .doc(user.userId)
        .collection("mealPlans")
        .doc(weekId);

      const slotItem = {
        slotId: `${dateStr}-${slotType}`,
        slotType,
        recipeTitle,
        recipeId: args.recipe_id ? String(args.recipe_id) : null,
        recipeIsAntiWaste: Boolean(args.recipe_is_anti_waste),
        recipePrepTimeMinutes:
          typeof args.recipe_prep_time_minutes === "number" ? args.recipe_prep_time_minutes : null,
        servings: typeof args.servings === "number" ? args.servings : null,
        notes: typeof args.notes === "string" ? args.notes.trim() : "",
        isCooked: Boolean(args.is_cooked),
      };

      await adminDb.runTransaction(async (tx) => {
        const snap = await tx.get(planRef);
        const existing = snap.exists ? snap.data() || {} : {};
        const days = { ...(existing.days || {}) };
        const existingDay = days[dateStr] || {
          date: dateStr,
          dayName: DAY_NAMES_IT[dateObj.getDay()] || "Lunedì",
          slots: { colazione: null, pranzo: null, merenda: null, cena: null },
        };

        days[dateStr] = {
          ...existingDay,
          slots: { ...existingDay.slots, [slotType]: slotItem },
        };

        tx.set(planRef, {
          weekId,
          userId: user.userId,
          startDate: existing.startDate || weekInfo.startDate,
          endDate: existing.endDate || weekInfo.endDate,
          days,
          updatedAt: FieldValue.serverTimestamp(),
          ...(snap.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
        });
      });

      return { text: `Slot ${slotType} del ${dateStr} aggiornato con '${recipeTitle}' (${weekId}).` };
    }

    case "meal_plan_remove_slot": {
      const dateObj = parseIsoDateSafe(args.date);
      const dateStr = String(args.date).trim();
      const slotType = String(args.slot_type || "").trim();
      if (!VALID_SLOTS.has(slotType)) {
        throw new Error(`Slot non valido: '${slotType}'.`);
      }

      const weekInfo = getIsoWeekInfo(dateObj);
      const weekId =
        typeof args.week_id === "string" && args.week_id.trim()
          ? args.week_id.trim()
          : weekInfo.weekId;

      const planRef = adminDb
        .collection("users")
        .doc(user.userId)
        .collection("mealPlans")
        .doc(weekId);

      await adminDb.runTransaction(async (tx) => {
        const snap = await tx.get(planRef);
        if (!snap.exists) return;
        const data = snap.data() || {};
        if (!data.days?.[dateStr]?.slots) return;

        const days = { ...data.days };
        days[dateStr] = {
          ...days[dateStr],
          slots: { ...days[dateStr].slots, [slotType]: null },
        };

        tx.update(planRef, {
          days,
          updatedAt: FieldValue.serverTimestamp(),
        });
      });

      return { text: `Slot ${slotType} del ${dateStr} rimosso (${weekId}).` };
    }

    case "meal_plan_clear_week": {
      const weekInfo = getIsoWeekInfo();
      const weekId =
        typeof args.week_id === "string" && args.week_id.trim()
          ? args.week_id.trim()
          : weekInfo.weekId;

      await adminDb
        .collection("users")
        .doc(user.userId)
        .collection("mealPlans")
        .doc(weekId)
        .delete();

      return { text: `Piano pasti della settimana ${weekId} svuotato.` };
    }

    default:
      return null;
  }
}
