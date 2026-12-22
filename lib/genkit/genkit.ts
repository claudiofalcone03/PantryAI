"use server";

import {
  DEFAULT_GEMINI_MODEL,
  recipeExpirationFlow,
  recipeFromIngredientsFlow,
  recipeChatbotFlow,
  analyzeImageProductsFlow,
  voiceDictationParserFlow,
  antiWasteWeeklyPlanFlow,
  singleMealSuggestionFlow,
  pantryCopilotFlow,
  memorySpecialistFlow,
  extractStructuredRecipeFlow,
  generateMealInstructionsFlow,
  detectMemoryPrinciplesFlow,
  GENKIT_FLOWS_MANIFEST,
} from "./flows";
import type {
  DetectedMemoryFact,
  DetectedProductItem,
  ExistingPantryProduct,
  VoiceParsingResult,
  AIMealPlanResponse,
  PantryCopilotContext,
  PantryCopilotResult,
  GenkitFlowMetadata,
  IdentifiedProductResult,
  PantryContextProduct,
} from "./types";
import type { Recipe } from "@/types/firestore/recipeType";
import { parseRecipeFromChatText } from "@/lib/domain/recipeParser";
import { verifyFirebaseIdTokenString } from "@/lib/server/auth";
import { createGeminiLiveSessionToken } from "@/lib/server/liveTokenService";

export async function getGeminiModelName() {
  return DEFAULT_GEMINI_MODEL;
}

export async function getGenkitFlowsCatalog(): Promise<GenkitFlowMetadata[]> {
  return GENKIT_FLOWS_MANIFEST;
}

export async function generateRecipeExpiration(
  prodotti: { nome: string; quantita: string }[],
  userDietaryContext?: string
): Promise<string> {
  try {
    return await recipeExpirationFlow({ prodotti, userDietaryContext });
  } catch (error) {
    console.error("[Genkit Flow: recipeExpirationFlow] Errore esecuzione:", error);
    return "Generazione ricetta fallita.";
  }
}

export async function generateRecipeFromIngredients(
  prodotti: { nome: string; quantita: string }[],
  userDietaryContext?: string
): Promise<string> {
  try {
    return await recipeFromIngredientsFlow({ prodotti, userDietaryContext });
  } catch (error) {
    console.error("[Genkit Flow: recipeFromIngredientsFlow] Errore esecuzione:", error);
    return "Generazione ricetta fallita.";
  }
}

export async function generateRecipeChatbot(
  promptChatbot: string,
  history: { role: "user" | "ai"; content: string }[] = [],
  prodotti?: { nome: string; quantita: string }[],
  userDietaryContext?: string
): Promise<string> {
  try {
    return await recipeChatbotFlow({ promptChatbot, history, prodotti, userDietaryContext });
  } catch (error) {
    console.error("[Genkit Flow: recipeChatbotFlow] Errore esecuzione:", error);
    return "Ops, si è verificato un errore durante la generazione della risposta.";
  }
}

export async function chatWithChefAI(
  message: string,
  history: { role: "user" | "ai"; content: string }[] = [],
  pantryItems: string[] = [],
  userDietaryContext?: string
): Promise<string> {
  // Evita di anteporre "1 di " a stringhe già formattate (es. "2 pz di Latte")
  const prodotti = pantryItems.map((item) => ({ nome: item, quantita: "" }));
  return generateRecipeChatbot(message, history, prodotti, userDietaryContext);
}

export async function analyzeImageProducts(
  base64Image: string,
  pantryCategories?: string[]
): Promise<{ products: DetectedProductItem[]; success: boolean }> {
  try {
    return await analyzeImageProductsFlow({ base64Image, pantryCategories });
  } catch (error) {
    console.error("[Genkit Flow: analyzeImageProductsFlow] Errore analisi visiva:", error);
    return { products: [], success: false };
  }
}

export async function identifyProductFromImage(
  base64Image: string
): Promise<IdentifiedProductResult> {
  const multiResult = await analyzeImageProducts(base64Image);
  if (multiResult.success && multiResult.products.length > 0) {
    const first = multiResult.products[0]!;
    return {
      productName: first.name,
      productCategory: first.category,
      success: true,
    };
  }
  return {
    productName: "",
    productCategory: "Altro",
    success: false,
  };
}

export async function transcribeAndParseVoiceInput(
  audioBase64: string,
  mimeType = "audio/webm",
  contextMode: "shopping_list" | "inventory" | "chat_message" = "shopping_list",
  pantryCategories?: string[],
  existingProducts?: ExistingPantryProduct[]
): Promise<VoiceParsingResult> {
  try {
    return await voiceDictationParserFlow({
      audioBase64,
      mimeType,
      contextMode,
      pantryCategories,
      existingProducts,
    });
  } catch (error) {
    console.error("[Genkit Flow: voiceDictationParserFlow] Errore elaborazione audio:", error);
    return { rawTranscript: "", items: [], success: false };
  }
}

/**
 * Restituisce un Ephemeral Token e wsUrl per Gemini Live.
 * Valida obbligatoriamente il Firebase ID Token in dev e prod.
 * Non restituisce MAI GEMINI_API_KEY al client.
 */
export async function getGeminiLiveConfig(clientAuthToken?: string): Promise<{
  wsUrl: string;
  token?: string;
  model: string;
  expiresAt?: string;
  error?: string;
}> {
  try {
    if (!clientAuthToken || typeof clientAuthToken !== "string" || !clientAuthToken.trim()) {
      return {
        wsUrl: "",
        model: "",
        error: "Richiesta non autorizzata: autenticazione necessaria.",
      };
    }

    const user = await verifyFirebaseIdTokenString(clientAuthToken);
    const session = await createGeminiLiveSessionToken(user.uid);
    return {
      wsUrl: session.wsUrl,
      token: session.token,
      model: session.model,
      expiresAt: session.expiresAt,
    };
  } catch (error) {
    console.error("[getGeminiLiveConfig] Errore emissione token effimero:", error);
    return {
      wsUrl: "",
      model: "",
      error:
        error instanceof Error
          ? error.message
          : "Impossibile inizializzare la sessione vocale Live.",
    };
  }
}

export async function buildLiveChefPantryContext(
  prodotti: PantryContextProduct[] = [],
  customRecipeContext: string = "",
  userDietaryContext: string = ""
): Promise<string> {
  const parts: string[] = [];
  const safeProdotti = Array.isArray(prodotti) ? prodotti : [];

  if (userDietaryContext && userDietaryContext.trim()) {
    parts.push(userDietaryContext.trim());
  }

  if (safeProdotti.length > 0) {
    const expiringItems = safeProdotti.filter((p) => p && p.isExpiringSoon);
    const standardItems = safeProdotti.filter((p) => p && !p.isExpiringSoon);

    let dispensaText = "--- STATO REALE DISPENSA UTENTE ---\n";
    if (expiringItems.length > 0) {
      dispensaText +=
        "⚠️ PRODOTTI IN SCADENZA RAVVICINATA (USARE CON MASSIMA PRIORITÀ CONTRO GLI SPRECHI):\n";
      dispensaText += expiringItems
        .map(
          (p) =>
            `• ${p.name}: quantità ${p.quantity}${p.category ? ` [${p.category}]` : ""}${
              p.expiryDate ? ` (scadenza: ${p.expiryDate})` : ""
            }`
        )
        .join("\n");
      dispensaText += "\n\n";
    }

    if (standardItems.length > 0) {
      dispensaText += "ALTRI INGREDIENTI DISPONIBILI NELLA DISPENSA:\n";
      dispensaText += standardItems
        .map((p) => `• ${p.name}: quantità ${p.quantity}${p.category ? ` [${p.category}]` : ""}`)
        .join("\n");
      dispensaText += "\n\n";
    }

    dispensaText +=
      "LINEE GUIDA CHEF VOCALE:\n" +
      "1. Conosci perfettamente la lista sopra. Quando l'utente ti chiede 'cosa posso cucinare?' o idee ricette, proponi SOLO piatti realizzabili con questi ingredienti, privilegiando quelli in scadenza.\n" +
      "2. Non inventare ingredienti esotici non presenti. Puoi dare per scontati solo condimenti elementari (olio, sale, pepe, acqua).\n" +
      "3. Se l'utente ti chiede un ingrediente assente, confermagli chiaramente che non è presente nella sua dispensa.\n" +
      "4. RITMO E VOCE: Rispondi SEMPRE in italiano con ritmo CALMO, RILASSATO, NATURALE e TRANQUILLO. Scandisci bene ogni singola parola senza alcuna fretta, facendo pause naturali tra le frasi (2-3 frasi brevi, calde e rassicuranti per intervento). Non parlare mai velocemente.";

    parts.push(dispensaText);
  } else {
    parts.push(
      "DISPENSA ATTUALE: Al momento non ci sono prodotti registrati nella dispensa dell'utente. Chiedi cordialmente all'utente quali ingredienti ha a portata di mano."
    );
  }

  if (customRecipeContext && customRecipeContext.trim()) {
    parts.push(`CONTESTO RICETTA/AZIONE IN CORSO: ${customRecipeContext.trim()}`);
  }

  return parts.join("\n\n");
}

export async function generateAIAntiWasteWeeklyPlan(
  days: { dateStr: string; dayName: string }[],
  expiringProducts: { name: string; quantity: string; expiryDate?: string }[] = [],
  availableProducts: { name: string; quantity: string }[] = [],
  userDietaryContext?: string
): Promise<AIMealPlanResponse | null> {
  try {
    return await antiWasteWeeklyPlanFlow({
      days,
      expiringProducts,
      availableProducts,
      userDietaryContext,
    });
  } catch (err) {
    console.error("[Genkit Flow: antiWasteWeeklyPlanFlow] Errore esecuzione:", err);
    return null;
  }
}

export async function generateSingleMealSuggestion(
  slotType: "colazione" | "pranzo" | "merenda" | "cena",
  dayName: string,
  expiringProducts: { name: string; quantity: string }[] = [],
  availableProducts: { name: string; quantity: string }[] = [],
  userDietaryContext?: string
): Promise<{
  recipeTitle: string;
  notes?: string;
  ingredients: { name: string; quantity?: string }[];
} | null> {
  try {
    return await singleMealSuggestionFlow({
      slotType,
      dayName,
      expiringProducts,
      availableProducts,
      userDietaryContext,
    });
  } catch (err) {
    console.error("[Genkit Flow: singleMealSuggestionFlow] Errore esecuzione:", err);
    return null;
  }
}

export async function chatWithPantryCopilot(
  message: string,
  history: { role: "user" | "assistant"; content: string }[] = [],
  context: PantryCopilotContext = {}
): Promise<PantryCopilotResult> {
  return pantryCopilotFlow({ message, history, context });
}

export async function chatWithMemorySpecialist(
  message: string,
  history: { role: "user" | "assistant"; content: string }[] = [],
  userDietaryContext: string = ""
): Promise<PantryCopilotResult> {
  return memorySpecialistFlow({ message, history, userDietaryContext });
}

export async function extractStructuredRecipe(
  chatText: string,
  isAntiWaste = false
): Promise<Omit<Recipe, "recipeId" | "recipeAuthorUid" | "recipeCreatedAt">> {
  try {
    const structured = await extractStructuredRecipeFlow({ chatText, isAntiWaste });
    return {
      recipeTitle: structured.recipeTitle,
      recipeDescription: structured.recipeDescription,
      recipeIngredients: structured.recipeIngredients,
      recipeInstructions: structured.recipeInstructions,
      recipePrepTimeMinutes: structured.recipePrepTimeMinutes,
      recipeServings: structured.recipeServings,
      recipeDifficulty: structured.recipeDifficulty || "facile",
      recipeIsAntiWaste: structured.recipeIsAntiWaste ?? isAntiWaste,
    };
  } catch (error) {
    console.error("[Genkit Flow: extractStructuredRecipeFlow] Fallback errore esecuzione:", error);
    return parseRecipeFromChatText(chatText, isAntiWaste);
  }
}

export async function generateMealInstructions(
  recipeTitle: string,
  ingredients: { name: string; quantity?: string }[] = [],
  notes?: string,
  userDietaryContext?: string
): Promise<{ instructions: string[]; prepTimeMinutes?: number }> {
  try {
    return await generateMealInstructionsFlow({
      recipeTitle,
      ingredients,
      notes,
      userDietaryContext,
    });
  } catch (err) {
    console.error("[Genkit Flow: generateMealInstructionsFlow] Errore esecuzione:", err);
    return {
      instructions: [
        notes ||
          "Prepara gli ingredienti indicati e procedi alla cottura secondo le tecniche tipiche del piatto.",
      ],
      prepTimeMinutes: 20,
    };
  }
}

export async function detectMemoryPrinciples(
  userMessage: string,
  existingPrinciples: string[] = []
): Promise<DetectedMemoryFact[]> {
  try {
    const result = await detectMemoryPrinciplesFlow({ userMessage, existingPrinciples });
    return result.facts || [];
  } catch (err) {
    console.warn("[detectMemoryPrinciples] Errore esecuzione:", err);
    return [];
  }
}
