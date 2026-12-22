import { z } from "genkit";
import { ai, safeAiGenerate } from "../client";
import { extractJsonFromResponse } from "../json";
import type { AIMealPlanResponse } from "../types";

export const AntiWasteWeeklyPlanInputSchema = z.object({
  days: z.array(
    z.object({
      dateStr: z.string(),
      dayName: z.string(),
    })
  ),
  expiringProducts: z
    .array(
      z.object({
        name: z.string(),
        quantity: z.string(),
        expiryDate: z.string().optional(),
      })
    )
    .optional()
    .default([]),
  availableProducts: z
    .array(
      z.object({
        name: z.string(),
        quantity: z.string(),
      })
    )
    .optional()
    .default([]),
  userDietaryContext: z.string().optional(),
});

export const antiWasteWeeklyPlanFlow = ai.defineFlow(
  {
    name: "antiWasteWeeklyPlanFlow",
    inputSchema: AntiWasteWeeklyPlanInputSchema,
    outputSchema: z.any(),
  },
  async ({ days, expiringProducts = [], availableProducts = [], userDietaryContext }) => {
    if (!days || !Array.isArray(days) || days.length === 0) {
      return { days: {} };
    }

    let pantryContext = "PRODOTTI IN DISPENSA:\n";
    if (expiringProducts.length > 0) {
      pantryContext +=
        "⚠️ INGREDIENTI IN SCADENZA RAVVICINATA (DA CONSUMARE NEI PRIMI GIORNI: Lun-Mar-Mer):\n" +
        expiringProducts
          .map(
            (p) => `- ${p.name} (${p.quantity})${p.expiryDate ? ` [scade il ${p.expiryDate}]` : ""}`
          )
          .join("\n") +
        "\n\n";
    }
    if (availableProducts.length > 0) {
      pantryContext +=
        "ALTRI INGREDIENTI DISPONIBILI:\n" +
        availableProducts.map((p) => `- ${p.name} (${p.quantity})`).join("\n") +
        "\n";
    }

    const dietaryBlock =
      userDietaryContext && userDietaryContext.trim()
        ? `\n${userDietaryContext.trim()}\nRISPETTA RIGOROSAMENTE regime alimentare, allergie e preferenze indicate.\n`
        : "";

    const daysList = days.map((d) => `${d.dateStr} (${d.dayName})`).join(", ");

    const prompt = `Sei lo Chef AI di PantryAI, un assistente culinario esperto e sostenibile specializzato nella riduzione attiva dello spreco alimentare domestico.
Crea un piano pasti settimanale bilanciato per i seguenti 7 giorni: ${daysList}.

${pantryContext}${dietaryBlock}

REGOLE FONDAMENTALI:
1. Per ogni giorno fornisci i 4 pasti: "colazione", "pranzo", "merenda", "cena".
2. PRIORITÀ ASSOLUTA ANTI-SPRECO: Pianifica gli ingredienti in scadenza nei primi giorni della settimana (Lunedì, Martedì, Mercoledì) per evitare che vadano a male. Contrassegna questi pasti con "recipeIsAntiWaste": true.
3. Varia i pasti: alterna carboidrati, proteine (legumi, carne, pesce, uova) e verdure.
4. Per ogni pasto includi una breve lista dei principali "ingredients" con dosi realistiche e un breve consiglio o nota ("notes").

Rispondi RIGOROSAMENTE con un oggetto JSON valido con questa struttura esatta:
{
  "days": {
    "YYYY-MM-DD": {
      "colazione": { "recipeTitle": "Nome Piatto", "recipeIsAntiWaste": false, "notes": "Consiglio", "ingredients": [{ "name": "Ingrediente", "quantity": "dose" }] },
      "pranzo": { "recipeTitle": "Nome Piatto", "recipeIsAntiWaste": true, "notes": "Consiglio", "ingredients": [{ "name": "Ingrediente", "quantity": "dose" }] },
      "merenda": { "recipeTitle": "Nome Piatto", "recipeIsAntiWaste": false, "notes": "Consiglio", "ingredients": [{ "name": "Ingrediente", "quantity": "dose" }] },
      "cena": { "recipeTitle": "Nome Piatto", "recipeIsAntiWaste": true, "notes": "Consiglio", "ingredients": [{ "name": "Ingrediente", "quantity": "dose" }] }
    }
  }
}`;

    const messages = [{ role: "user" as const, content: [{ text: prompt }] }];
    const { text } = await safeAiGenerate(
      { messages },
      { json: true, timeoutMs: 45_000, maxOutputTokens: 8192 }
    );
    if (!text) return null;

    try {
      return extractJsonFromResponse<AIMealPlanResponse>(text);
    } catch (parseErr) {
      console.warn("[antiWasteWeeklyPlanFlow] Errore parsing piano pasti:", parseErr);
      return null;
    }
  }
);

export const SingleMealSuggestionInputSchema = z.object({
  slotType: z.enum(["colazione", "pranzo", "merenda", "cena"]),
  dayName: z.string(),
  expiringProducts: z
    .array(
      z.object({
        name: z.string(),
        quantity: z.string(),
      })
    )
    .optional()
    .default([]),
  availableProducts: z
    .array(
      z.object({
        name: z.string(),
        quantity: z.string(),
      })
    )
    .optional()
    .default([]),
  userDietaryContext: z.string().optional(),
});

export const singleMealSuggestionFlow = ai.defineFlow(
  {
    name: "singleMealSuggestionFlow",
    inputSchema: SingleMealSuggestionInputSchema,
    outputSchema: z.any(),
  },
  async ({ slotType, dayName, expiringProducts = [], availableProducts = [], userDietaryContext }) => {
    if (!slotType || !dayName || !dayName.trim()) {
      return null;
    }

    let context = "";
    if (expiringProducts.length > 0) {
      context += `Ingredienti in scadenza prioritaria: ${expiringProducts.map((p) => p.name).join(", ")}. `;
    }
    if (availableProducts.length > 0) {
      context += `Altri ingredienti in casa: ${availableProducts.map((p) => p.name).join(", ")}.`;
    }

    const dietaryBlock =
      userDietaryContext && userDietaryContext.trim()
        ? `\n${userDietaryContext.trim()}\nRISPETTA RIGOROSAMENTE regime alimentare, allergie e preferenze indicate.\n`
        : "";

    const prompt = `Consiglia un singolo pasto appetitoso e facile per: ${slotType.toUpperCase()} di ${dayName}.
${context}${dietaryBlock}
Prediligi ingredienti in scadenza per evitare sprechi.

Rispondi SOLO con un JSON valido:
{
  "recipeTitle": "Nome Piatto",
  "notes": "Breve consiglio dello chef",
  "ingredients": [
    { "name": "Ingrediente", "quantity": "quantità" }
  ]
}`;

    const messages = [{ role: "user" as const, content: [{ text: prompt }] }];
    const { text } = await safeAiGenerate(
      { messages },
      { json: true, maxOutputTokens: 1536 }
    );
    if (!text) return null;

    try {
      return extractJsonFromResponse<{
        recipeTitle: string;
        notes?: string;
        ingredients: { name: string; quantity?: string }[];
      }>(text);
    } catch (parseErr) {
      console.warn("[singleMealSuggestionFlow] Errore parsing suggerimento pasto:", parseErr);
      return null;
    }
  }
);
