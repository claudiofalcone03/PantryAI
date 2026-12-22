import { z } from "genkit";
import { parseRecipeFromChatText } from "@/lib/domain/recipeParser";
import { ai, safeAiGenerate } from "../client";
import { extractJsonFromResponse } from "../json";

const formatIngredientPrompt = (p: { nome: string; quantita: string }) => {
  const qty = (p.quantita || "").trim();
  return qty ? `${qty} di ${p.nome}` : p.nome;
};

// ============================================================================
// 1. FLOW: RECIPE FROM EXPIRATION
// ============================================================================
export const RecipeExpirationInputSchema = z.union([
  z.array(
    z.object({
      nome: z.string(),
      quantita: z.string(),
    })
  ),
  z.object({
    prodotti: z.array(
      z.object({
        nome: z.string(),
        quantita: z.string(),
      })
    ),
    userDietaryContext: z.string().optional(),
  }),
]);

export const recipeExpirationFlow = ai.defineFlow(
  {
    name: "recipeExpirationFlow",
    inputSchema: RecipeExpirationInputSchema,
    outputSchema: z.string(),
  },
  async (input) => {
    const prodotti = Array.isArray(input) ? input : input.prodotti;
    const dietaryContext = Array.isArray(input) ? "" : input.userDietaryContext || "";

    if (!prodotti || prodotti.length === 0) {
      return "Nessun prodotto in scadenza selezionato per la generazione della ricetta.";
    }

    const ingredientiFormattati = prodotti.map(formatIngredientPrompt).join(", ");
    let promptExpiration = `Sei uno chef esperto. I seguenti ingredienti stanno per scadere: ${ingredientiFormattati}. Crea una breve ricetta per utilizzarli, evitando gli sprechi.`;
    if (dietaryContext) {
      promptExpiration += `\n${dietaryContext}\nRISPETTA RIGOROSAMENTE le preferenze alimentari e allergie specificate sopra.`;
    }

    const { text } = await safeAiGenerate(promptExpiration, { maxOutputTokens: 2048 });
    return text || "Generazione ricetta fallita.";
  }
);

// ============================================================================
// 2. FLOW: RECIPE FROM SELECTED INGREDIENTS
// ============================================================================
export const RecipeFromIngredientsInputSchema = z.union([
  z.array(
    z.object({
      nome: z.string(),
      quantita: z.string(),
    })
  ),
  z.object({
    prodotti: z.array(
      z.object({
        nome: z.string(),
        quantita: z.string(),
      })
    ),
    userDietaryContext: z.string().optional(),
  }),
]);

export const recipeFromIngredientsFlow = ai.defineFlow(
  {
    name: "recipeFromIngredientsFlow",
    inputSchema: RecipeFromIngredientsInputSchema,
    outputSchema: z.string(),
  },
  async (input) => {
    const prodotti = Array.isArray(input) ? input : input.prodotti;
    const dietaryContext = Array.isArray(input) ? "" : input.userDietaryContext || "";

    if (!prodotti || prodotti.length === 0) {
      return "Nessun ingrediente selezionato dalla dispensa.";
    }

    const ingredientiFormattati = prodotti.map(formatIngredientPrompt).join(", ");
    let promptSelected = `Sei uno chef esperto. L'utente ha selezionato i seguenti ingredienti dalla sua dispensa: ${ingredientiFormattati}. Crea una ricetta gustosa per utilizzarli al meglio. Cerca di essere creativo ma pratico.`;
    if (dietaryContext) {
      promptSelected += `\n${dietaryContext}\nRISPETTA RIGOROSAMENTE le preferenze alimentari e allergie specificate sopra.`;
    }

    const { text } = await safeAiGenerate(promptSelected, { maxOutputTokens: 2048 });
    return text || "Generazione ricetta fallita.";
  }
);

// ============================================================================
// 3. FLOW: CHEF AI RECIPE CHATBOT
// ============================================================================
export const RecipeChatbotInputSchema = z.object({
  promptChatbot: z.string(),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "ai"]),
        content: z.string(),
      })
    )
    .optional()
    .default([]),
  prodotti: z
    .array(
      z.object({
        nome: z.string(),
        quantita: z.string(),
      })
    )
    .optional(),
  userDietaryContext: z.string().optional(),
});

const promptChefRole = `Sei uno chef esperto e un assistente culinario personale. Il tuo obiettivo è aiutare l'utente con ricette deliziose, consigli pratici e idee per ridurre gli sprechi.
Regole fondamentali di formattazione della ricetta:
- Usa sempre Markdown pulito e ben strutturato.
- Intestazione principale: inizia con '# Nome Ricetta' (senza prefissi numerici come '1.' o categorie come 'Per i Dolci:').
- Sezione Ingredienti: intitola '## Ingredienti' ed elenca ciascun ingrediente su una riga separata con punto elenco (- Quantità Nome). Non inserire MAI più ingredienti diversi sulla stessa riga separati da virgole.
- Sezione Preparazione: intitola '## Preparazione' ed elenca i passaggi numerati (1. Passaggio, 2. Passaggio).
- Note o consigli di servizio: se presenti, inseriscili alla fine sotto '## Consigli dello Chef' e MAI all'interno della lista degli ingredienti.
- Se l'utente ha preferenze alimentari, allergie o principi memorizzati, applicali con scrupolo assoluto e indica eventuali sostituzioni idonee.`;

export const recipeChatbotFlow = ai.defineFlow(
  {
    name: "recipeChatbotFlow",
    inputSchema: RecipeChatbotInputSchema,
    outputSchema: z.string(),
  },
  async ({ promptChatbot, history = [], prodotti, userDietaryContext }) => {
    if (!promptChatbot || !promptChatbot.trim()) {
      return "Scrivi una domanda o una richiesta culinaria per iniziare.";
    }

    let contextDispensa = "";
    if (prodotti && prodotti.length > 0) {
      const ingredientiFormattati = prodotti.map(formatIngredientPrompt).join(", ");
      contextDispensa = ` Contesto aggiuntivo: l'utente ha attualmente a disposizione nella sua dispensa i seguenti ingredienti: ${ingredientiFormattati}. Quando suggerisci una ricetta o rispondi, tieni a mente questi ingredienti e cerca di dare la priorità a ciò che l'utente ha già, se pertinente alla sua richiesta.`;
    }

    let systemPrompt = promptChefRole + contextDispensa;
    if (userDietaryContext) {
      systemPrompt += `\n${userDietaryContext}\n`;
    }

    const cappedHistory = history.slice(-12);
    const messages = [
      { role: "system" as const, content: [{ text: systemPrompt }] },
      ...cappedHistory.map((msg) => ({
        role: msg.role === "ai" ? ("model" as const) : ("user" as const),
        content: [{ text: msg.content }],
      })),
      { role: "user" as const, content: [{ text: promptChatbot }] },
    ];

    const { text } = await safeAiGenerate({ messages }, { maxOutputTokens: 2048 });
    return text || "Ops, si è verificato un errore durante la generazione della risposta.";
  }
);

// ============================================================================
// 4. FLOW: EXTRACT STRUCTURED RECIPE FROM CHAT
// ============================================================================
export const ExtractStructuredRecipeInputSchema = z.object({
  chatText: z.string(),
  isAntiWaste: z.boolean().optional().default(false),
});

export const ExtractStructuredRecipeOutputSchema = z.object({
  recipeTitle: z.string(),
  recipeDescription: z.string().optional(),
  recipeIngredients: z.array(
    z.object({
      name: z.string(),
      quantity: z.string().optional(),
    })
  ),
  recipeInstructions: z.array(z.string()),
  recipePrepTimeMinutes: z.number().nullable().optional(),
  recipeServings: z.number().nullable().optional(),
  recipeDifficulty: z.enum(["facile", "media", "difficile"]).nullable().optional(),
  recipeIsAntiWaste: z.boolean().optional(),
});

function buildStructuredFallback(chatText: string, isAntiWaste: boolean) {
  const fallback = parseRecipeFromChatText(chatText, isAntiWaste);
  return {
    recipeTitle: fallback.recipeTitle,
    recipeDescription: fallback.recipeDescription || undefined,
    recipeIngredients: fallback.recipeIngredients,
    recipeInstructions: fallback.recipeInstructions,
    recipePrepTimeMinutes: fallback.recipePrepTimeMinutes,
    recipeServings: fallback.recipeServings,
    recipeDifficulty: fallback.recipeDifficulty,
    recipeIsAntiWaste: fallback.recipeIsAntiWaste,
  };
}

export const extractStructuredRecipeFlow = ai.defineFlow(
  {
    name: "extractStructuredRecipeFlow",
    inputSchema: ExtractStructuredRecipeInputSchema,
    outputSchema: ExtractStructuredRecipeOutputSchema,
  },
  async ({ chatText, isAntiWaste = false }) => {
    if (!chatText || !chatText.trim()) {
      return buildStructuredFallback(chatText, isAntiWaste);
    }

    const promptText = `Sei un assistente culinario specializzato nell'estrazione e formattazione di ricette per la memorizzazione in un database strutturato.
Dato il seguente testo o messaggio dello chef AI contenente una ricetta:
---
${chatText}
---
Estrai e formatta la ricetta nei seguenti campi JSON:
1. "recipeTitle": Titolo pulito, appetitoso e privo di prefissi (elimina numeri di elenco come '1.', etichette come 'Per i Dolci:', 'Opzione 1:', e virgolette).
2. "recipeDescription": Breve frase di descrizione sul piatto.
3. "recipeIngredients": Array di oggetti { name: string, quantity?: string }. Ogni alimento deve essere separato nell'array. Escludi note di servizio.
4. "recipeInstructions": Array di stringhe con i passaggi cronologici effettivi della preparazione.
5. "recipePrepTimeMinutes": Tempo stimato in minuti (numero intero, default 20).
6. "recipeServings": Numero di porzioni (numero intero, default 2).
7. "recipeDifficulty": "facile" | "media" | "difficile".
8. "recipeIsAntiWaste": ${isAntiWaste}.

Rispondi ESCLUSIVAMENTE con un oggetto JSON valido.`;

    try {
      const { text } = await safeAiGenerate(promptText, {
        json: true,
        maxOutputTokens: 2048,
      });
      if (!text) return buildStructuredFallback(chatText, isAntiWaste);

      const parsed = extractJsonFromResponse<any>(text);
      if (!parsed || !parsed.recipeTitle) return buildStructuredFallback(chatText, isAntiWaste);

      const ingredients = Array.isArray(parsed.recipeIngredients)
        ? parsed.recipeIngredients
            .filter((i: any) => i && i.name && typeof i.name === "string")
            .map((i: any) => ({
              name: String(i.name).trim(),
              quantity: i.quantity ? String(i.quantity).trim() : undefined,
            }))
        : [];

      const instructions = Array.isArray(parsed.recipeInstructions)
        ? parsed.recipeInstructions
            .map((s: any) => String(s).trim())
            .filter((s: string) => s && s !== "--" && s !== "-")
        : [];

      const difficultyVal: "facile" | "media" | "difficile" =
        parsed.recipeDifficulty === "media" || parsed.recipeDifficulty === "difficile"
          ? parsed.recipeDifficulty
          : "facile";

      return {
        recipeTitle: String(parsed.recipeTitle).replace(/^["'«“](.*)["'»”]$/, "$1").trim(),
        recipeDescription: parsed.recipeDescription
          ? String(parsed.recipeDescription).trim()
          : undefined,
        recipeIngredients:
          ingredients.length > 0 ? ingredients : [{ name: "Ingredienti della ricetta" }],
        recipeInstructions: instructions.length > 0 ? instructions : [chatText.trim()],
        recipePrepTimeMinutes:
          typeof parsed.recipePrepTimeMinutes === "number" ? parsed.recipePrepTimeMinutes : 20,
        recipeServings: typeof parsed.recipeServings === "number" ? parsed.recipeServings : 2,
        recipeDifficulty: difficultyVal,
        recipeIsAntiWaste: isAntiWaste,
      };
    } catch (err) {
      console.warn("[extractStructuredRecipeFlow] Fallback a parser regex deterministico:", err);
      return buildStructuredFallback(chatText, isAntiWaste);
    }
  }
);

// ============================================================================
// 5. FLOW: GENERATE MEAL INSTRUCTIONS ON-DEMAND
// ============================================================================
export const GenerateMealInstructionsInputSchema = z.object({
  recipeTitle: z.string(),
  ingredients: z
    .array(
      z.object({
        name: z.string(),
        quantity: z.string().optional(),
      })
    )
    .optional()
    .default([]),
  notes: z.string().optional(),
  userDietaryContext: z.string().optional(),
});

export const generateMealInstructionsFlow = ai.defineFlow(
  {
    name: "generateMealInstructionsFlow",
    inputSchema: GenerateMealInstructionsInputSchema,
    outputSchema: z.object({
      instructions: z.array(z.string()),
      prepTimeMinutes: z.number().optional(),
    }),
  },
  async ({ recipeTitle, ingredients = [], notes, userDietaryContext }) => {
    const ingredientsText =
      ingredients.length > 0
        ? ingredients.map((i) => `- ${i.name}${i.quantity ? ` (${i.quantity})` : ""}`).join("\n")
        : "Ingredienti standard della ricetta";

    let prompt = `Sei lo Chef AI di PantryAI. Crea il procedimento pratico passo-passo per preparare il seguente piatto pianificato:
PIATTO: "${recipeTitle}"
${notes ? `NOTE DELLO CHEF: "${notes}"` : ""}

INGREDIENTI:
${ingredientsText}`;

    if (userDietaryContext && userDietaryContext.trim()) {
      prompt += `\n\n${userDietaryContext.trim()}\nRISPETTA RIGOROSAMENTE le preferenze alimentari e allergie indicate.`;
    }

    prompt += `\n\nFornisci tra 3 e 6 passaggi pratici, chiari, cronologici e completi in lingua italiana.
Rispondi RIGOROSAMENTE con questo formato JSON:
{
  "instructions": [
    "Primo passaggio...",
    "Secondo passaggio..."
  ],
  "prepTimeMinutes": 20
}`;

    const messages = [{ role: "user" as const, content: [{ text: prompt }] }];
    const { text } = await safeAiGenerate(
      { messages },
      { json: true, maxOutputTokens: 1536 }
    );
    if (!text) return { instructions: [] };

    try {
      const parsed = extractJsonFromResponse<{ instructions: string[]; prepTimeMinutes?: number }>(
        text
      );
      return {
        instructions:
          Array.isArray(parsed.instructions) && parsed.instructions.length > 0
            ? parsed.instructions
            : [
                notes ||
                  "Prepara gli ingredienti e procedi alla cottura secondo le indicazioni della ricetta.",
              ],
        prepTimeMinutes: typeof parsed.prepTimeMinutes === "number" ? parsed.prepTimeMinutes : 20,
      };
    } catch (err) {
      console.warn("[generateMealInstructionsFlow] Errore parsing istruzioni:", err);
      return {
        instructions: [
          notes ||
            "Prepara gli ingredienti e procedi alla cottura secondo le indicazioni della ricetta.",
        ],
        prepTimeMinutes: 20,
      };
    }
  }
);
