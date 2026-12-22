import { z } from "genkit";
import { formatLocalISODate } from "@/lib/domain/dates";
import { findPantryMatch, type MatchableProduct } from "@/lib/domain/ingredientMatcher";
import type { ProposedAction } from "@/types/assistant/assistantType";
import { ai, safeAiGenerate } from "../client";
import { extractJsonFromResponse } from "../json";
import type { DetectedMemoryFact } from "../types";

const MemoryCategorySchema = z.enum([
  "diet",
  "taste_dislike",
  "taste_preference",
  "cooking_habit",
  "household",
  "other",
]);

const ProposedActionSchema = z.object({
  id: z.string().optional(),
  type: z.enum([
    "add_product",
    "update_quantity",
    "open_product",
    "freeze_product",
    "unfreeze_product",
    "consume_product",
    "add_to_shopping_list",
    "add_memory_fact",
  ]),
  title: z.string().optional(),
  description: z.string().optional(),
  status: z.enum(["pending", "applied", "cancelled"]).optional(),
  payload: z
    .object({
      productId: z.string().optional(),
      productName: z.string().optional(),
      productQuantity: z.number().finite().positive().max(999).optional(),
      productUnit: z.string().optional(),
      productCategory: z.string().optional(),
      productExpiryDate: z.string().optional(),
      shelfLifeDays: z.number().finite().positive().max(3650).optional(),
      shoppingItemName: z.string().optional(),
      memoryFactText: z.string().optional(),
      memoryFactCategory: MemoryCategorySchema.optional(),
    })
    .optional()
    .default({}),
});

const PRODUCT_TARGET_ACTIONS = new Set<ProposedAction["type"]>([
  "update_quantity",
  "open_product",
  "freeze_product",
  "unfreeze_product",
  "consume_product",
]);

// ============================================================================
// 1. FLOW: PANTRY COPILOT (CHATBOT WITH ACTIONABLE PROPOSALS)
// ============================================================================
export const PantryCopilotInputSchema = z.object({
  message: z.string(),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string(),
      })
    )
    .optional()
    .default([]),
  context: z
    .object({
      pantryName: z.string().optional(),
      categories: z.array(z.string()).optional(),
      products: z.array(z.any()).optional(),
      expiringProducts: z.array(z.any()).optional(),
      userDietaryContext: z.string().optional(),
    })
    .optional()
    .default({}),
});

export const pantryCopilotFlow = ai.defineFlow(
  {
    name: "pantryCopilotFlow",
    inputSchema: PantryCopilotInputSchema,
    outputSchema: z.object({
      reply: z.string(),
      proposedActions: z.array(z.any()),
      success: z.boolean(),
    }),
  },
  async ({ message, history = [], context = {} }) => {
    if (!message || !message.trim()) {
      return {
        reply: "Come posso aiutarti con la tua dispensa?",
        proposedActions: [],
        success: true,
      };
    }

    const todayStr = formatLocalISODate(new Date());
    const contextProducts = Array.isArray(context.products) ? context.products : [];

    const productsListStr = contextProducts
      .slice(0, 80)
      .map(
        (p: any) =>
          `- [ID: "${p.id}"] "${p.name}" (Q.tà: ${p.quantity} ${p.unit || "pz"}, Categoria: "${
            p.category || "Altro"
          }"${p.isOpened ? ", APERTO" : ""}${p.isFrozen ? ", CONGELATO" : ""}${
            p.expiryDateStr ? `, Scadenza: ${p.expiryDateStr}` : ""
          })`
      )
      .join("\n");

    const expiringListStr = (context.expiringProducts || [])
      .map((p: any) => `- "${p.name}" (Q.tà: ${p.quantity}, Scadenza: ${p.expiryDateStr || "imminente"})`)
      .join("\n");

    const categoriesStr =
      (context.categories || []).join(", ") ||
      "Pasta, Carne, Pesce, Latticini, Frutta, Verdura, Bevande, Surgelati, Dispensa, Altro";

    let systemPrompt = `Sei l'Assistente AI ufficiale della dispensa ("Pantry Copilot"). Il tuo compito è aiutare l'utente a gestire la sua dispensa casalinga, ridurre gli sprechi alimentari, rispondere a domande sui cibi disponibili, suggerire idee per i pasti e proporre modifiche alla dispensa, alla lista della spesa o alla memoria personale.

DATA ODIERNA: ${todayStr}
DISPENSA ATTUALE: "${context.pantryName || "Mia Dispensa"}"
CATEGORIE DISPONIBILI: ${categoriesStr}

ALIMENTI IN DISPENSA:
${productsListStr || "Nessun prodotto attualmente registrato."}

ALIMENTI IN SCADENZA IMMINENTE:
${expiringListStr || "Nessun alimento in scadenza critica."}`;

    if (context.userDietaryContext) {
      systemPrompt += `\n${context.userDietaryContext}\n`;
    }

    systemPrompt += `\nREGOLE ESSENZIALI:
1. Sii chiaro, empatico, amichevole e sintetico. Usa Markdown per formattare elenchi o suggerimenti.
2. Rispondi SEMPRE in lingua italiana.
3. Se l'utente fa una richiesta puramente informativa (es. "Cosa posso cucinare stasera?", "Cosa sta per scadere?", "Ho del latte?"), rispondi dettagliatamente usando le scorte fornite sopra, e lascia "proposedActions" vuoto ([]).
4. Se l'utente esprime un'intenzione operativa, NON applicare modifiche a scatola chiusa: inserisci l'azione corrispondente in "proposedActions".
5. RICONCILIAZIONE E DEDUPLICAZIONE PRODOTTI:
   - Se l'alimento acquistato o aggiunto è GIÀ presente in dispensa (rispettando eventuali qualificatori dietetici come 'senza lattosio' o 'di soia'), usa SEMPRE "update_quantity" con productId reale e nuova quantità totale.
   - Usa "add_product" ESCLUSIVAMENTE per alimenti non presenti.
6. Tipologie per "proposedActions":
   - "add_product": payload { productName, productQuantity, productUnit, productCategory, productExpiryDate (YYYY-MM-DD calcolata rispetto a ${todayStr}) }
   - "update_quantity": payload { productId, productName, productQuantity, productExpiryDate? }
   - "consume_product": payload { productId, productName, productQuantity? }
   - "open_product": payload { productId, productName, shelfLifeDays? }
   - "freeze_product": payload { productId, productName }
   - "unfreeze_product": payload { productId, productName }
   - "add_to_shopping_list": payload { shoppingItemName, productCategory?, productUnit? }
   - "add_memory_fact": payload { memoryFactText, memoryFactCategory ('diet'|'taste_dislike'|'taste_preference'|'cooking_habit'|'household'|'other') }

FORMATO RISPOSTA:
Rispondi RIGOROSAMENTE con un JSON valido:
{
  "reply": "Testo naturale della risposta...",
  "proposedActions": []
}`;

    const formattedHistory = history.slice(-6).map((h) => ({
      role: h.role === "assistant" ? ("model" as const) : ("user" as const),
      content: [{ text: h.content }],
    }));

    const messages = [
      { role: "system" as const, content: [{ text: systemPrompt }] },
      ...formattedHistory,
      { role: "user" as const, content: [{ text: message }] },
    ];

    const { text } = await safeAiGenerate(
      { messages },
      { json: true, maxOutputTokens: 2048 }
    );

    if (!text) {
      return {
        reply: "Non ho ricevuto risposta dall'assistente. Riprova tra poco.",
        proposedActions: [],
        success: false,
      };
    }

    try {
      const parsed = extractJsonFromResponse<{ reply?: string; proposedActions?: unknown[] }>(text);
      const rawActions = Array.isArray(parsed.proposedActions) ? parsed.proposedActions : [];

      const matchableProducts: Array<
        MatchableProduct & { productQuantity: number; productId: string }
      > = contextProducts
        .filter((p: any) => p && p.id && p.name)
        .map((p: any) => ({
          productId: String(p.id),
          productName: String(p.name),
          productQuantity: Number.isFinite(Number(p.quantity)) ? Number(p.quantity) : 0,
        }));
      const productsById = new Map(matchableProducts.map((p) => [p.productId, p]));

      const sanitizedActions: ProposedAction[] = [];

      rawActions.forEach((rawAct, idx) => {
        const validated = ProposedActionSchema.safeParse(rawAct);
        if (!validated.success) return;

        const act = validated.data;
        let actType: ProposedAction["type"] = act.type;
        const payload: ProposedAction["payload"] = { ...act.payload };
        let title = act.title || "Modifica dispensa";
        let description = act.description || "";

        if (payload.productExpiryDate && !/^\d{4}-\d{2}-\d{2}$/.test(payload.productExpiryDate)) {
          delete payload.productExpiryDate;
        }

        // Deduplicazione difensiva: add_product su prodotto già presente -> update_quantity
        if (actType === "add_product" && payload.productName && matchableProducts.length > 0) {
          const match = findPantryMatch(payload.productName, matchableProducts);
          if (match.matched && match.matchedProduct) {
            const existing = match.matchedProduct;
            const addedQty = payload.productQuantity ?? 1;
            const newTotalQty = existing.productQuantity + addedQty;

            actType = "update_quantity";
            payload.productId = existing.productId;
            payload.productName = existing.productName;
            payload.productQuantity = newTotalQty;
            title = `Aggiorna ${existing.productName}`;
            description = `Quantità aggiornata: ${newTotalQty} (in dispensa: ${existing.productQuantity} + ${addedQty})`;
          }
        }

        // Risoluzione e verifica productId via findPantryMatch su TUTTE le azioni su prodotto esistente
        if (PRODUCT_TARGET_ACTIONS.has(actType)) {
          let resolved = payload.productId ? productsById.get(payload.productId) : undefined;
          if (!resolved && payload.productName && matchableProducts.length > 0) {
            const match = findPantryMatch(payload.productName, matchableProducts);
            if (match.matched && match.matchedProduct) {
              resolved = match.matchedProduct;
            }
          }

          if (!resolved) {
            // Nessun prodotto reale risolto -> scarta l'azione per evitare falsi successi / errori runtime
            return;
          }

          payload.productId = resolved.productId;
          payload.productName = resolved.productName;
        }

        if (actType === "add_memory_fact") {
          const factText = (payload.memoryFactText || description || "").trim();
          if (!factText) return;
          payload.memoryFactText = factText;
          payload.memoryFactCategory = payload.memoryFactCategory || "taste_preference";
          title = act.title || "Memorizza preferenza";
        }

        sanitizedActions.push({
          id: act.id || `act_${Date.now()}_${idx}`,
          type: actType,
          title,
          description,
          status: "pending",
          payload,
        });
      });

      return {
        reply:
          typeof parsed.reply === "string" && parsed.reply.trim()
            ? parsed.reply
            : "Ecco le informazioni elaborate per la tua dispensa.",
        proposedActions: sanitizedActions,
        success: true,
      };
    } catch {
      return {
        reply: text,
        proposedActions: [],
        success: true,
      };
    }
  }
);

// ============================================================================
// 2. FLOW: DETECT ATOMIC MEMORY PRINCIPLES FROM USER CONVERSATION
// ============================================================================
export const DetectMemoryPrinciplesInputSchema = z.object({
  userMessage: z.string(),
  existingPrinciples: z.array(z.string()).optional().default([]),
});

export const detectMemoryPrinciplesFlow = ai.defineFlow(
  {
    name: "detectMemoryPrinciplesFlow",
    inputSchema: DetectMemoryPrinciplesInputSchema,
    outputSchema: z.object({
      facts: z.array(
        z.object({
          text: z.string(),
          category: MemoryCategorySchema,
        })
      ),
    }),
  },
  async ({ userMessage, existingPrinciples = [] }) => {
    if (!userMessage || userMessage.trim().length < 8) {
      return { facts: [] };
    }

    const existingBlock =
      existingPrinciples.length > 0
        ? `\nPRINCIPI GIÀ NOTI (NON RIPETERE O DUPLICARE):\n${existingPrinciples.map((p) => `- ${p}`).join("\n")}\n`
        : "";

    const prompt = `Sei un modulo specializzato nell'estrazione di memoria a lungo termine per PantryAI.
Analizza il seguente messaggio dell'utente in una chat di cucina o gestione dispensa:
"${userMessage}"
${existingBlock}
OBIETTIVO:
Identifica se l'utente ha esplicitato una sua PREFERENZA, ABITUDINE, GUSTO O VINCOLO PERSONALE DURATURO.

COSA ESTRARRE:
1. Gusti o ingredienti sgraditi -> "taste_dislike"
2. Gusti o ingredienti amati -> "taste_preference"
3. Vincoli dietetici o nutrizionali stabili -> "diet"
4. Abitudini di cottura -> "cooking_habit"
5. Contesto familiare/porzioni stabili -> "household"
6. Altro vincolo stabile -> "other"

COSA NON ESTRARRE:
- Richieste estemporanee contingenti ("Cosa cucino stasera?", "Cosa ho in dispensa?")
- Azioni sulla spesa o sulla dispensa ("Ho comprato le uova", "Aggiungi pane")
- Commenti temporanei ("Grazie mille", "Buona idea")
- Fatti già presenti nei PRINCIPI GIÀ NOTI.

Rispondi RIGOROSAMENTE con JSON:
{
  "facts": [
    {
      "text": "Frase atomica del fatto",
      "category": "diet" | "taste_dislike" | "taste_preference" | "cooking_habit" | "household" | "other"
    }
  ]
}`;

    const messages = [{ role: "user" as const, content: [{ text: prompt }] }];
    try {
      const { text } = await safeAiGenerate(
        { messages },
        { json: true, maxOutputTokens: 1024 }
      );
      if (!text) return { facts: [] };
      const parsed = extractJsonFromResponse<{ facts?: DetectedMemoryFact[] }>(text);
      const validCats = new Set(MemoryCategorySchema.options);
      const safeFacts = Array.isArray(parsed.facts)
        ? parsed.facts
            .filter((f) => f && typeof f.text === "string" && f.text.trim())
            .map((f) => ({
              text: f.text.trim(),
              category: validCats.has(f.category) ? f.category : "other",
            }))
        : [];
      return { facts: safeFacts };
    } catch (err) {
      console.warn("[detectMemoryPrinciplesFlow] Errore rilevamento memoria:", err);
      return { facts: [] };
    }
  }
);

// ============================================================================
// 3. FLOW: SPECIALIZED MEMORY & PREFERENCES AGENT
// ============================================================================
export const MemorySpecialistInputSchema = z.object({
  message: z.string(),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string(),
      })
    )
    .optional()
    .default([]),
  userDietaryContext: z.string().optional().default(""),
});

export const memorySpecialistFlow = ai.defineFlow(
  {
    name: "memorySpecialistFlow",
    inputSchema: MemorySpecialistInputSchema,
    outputSchema: z.object({
      reply: z.string(),
      proposedActions: z.array(z.any()),
      success: z.boolean(),
    }),
  },
  async ({ message, history = [], userDietaryContext = "" }) => {
    if (!message || !message.trim()) {
      return {
        reply: "Come posso aiutarti a personalizzare i tuoi gusti o la tua dieta?",
        proposedActions: [],
        success: true,
      };
    }

    const systemPrompt = `Sei il Subagente Memoria e Preferenze di PantryAI. Il tuo unico obiettivo è riconoscere e gestire i gusti personali, le intolleranze, le diete e le abitudini alimentari dell'utente in modo rapido ed empatico.

${userDietaryContext ? `CONTESTO DIETETICO ATTUALE DELL'UTENTE:\n${userDietaryContext}\n` : ""}

REGOLE ESSENZIALI:
1. Rispondi SEMPRE in lingua italiana, in modo cordiale, caldo e sintetico (1-2 frasi).
2. Se l'utente esprime un gusto, una preferenza, un'avversione o una regola personale:
   - Rispondi confermando di aver colto la preferenza e chiedendo se vuole memorizzarla ufficialmente.
   - Genera un'azione proposta nell'array "proposedActions" con type "add_memory_fact", payload { memoryFactText, memoryFactCategory }.
3. Se l'utente fa solo una domanda informativa, lascia "proposedActions" vuoto ([]).

FORMATO RISPOSTA (RIGOROSAMENTE JSON):
{
  "reply": "Testo naturale della risposta...",
  "proposedActions": []
}`;

    const formattedHistory = history.slice(-4).map((h) => ({
      role: h.role === "assistant" ? ("model" as const) : ("user" as const),
      content: [{ text: h.content }],
    }));

    const messages = [
      { role: "system" as const, content: [{ text: systemPrompt }] },
      ...formattedHistory,
      { role: "user" as const, content: [{ text: message }] },
    ];

    try {
      const { text } = await safeAiGenerate(
        { messages },
        { json: true, maxOutputTokens: 1024 }
      );

      if (!text) {
        return {
          reply: "Non ho ricevuto risposta dal servizio memoria. Riprova tra poco.",
          proposedActions: [],
          success: false,
        };
      }

      const parsed = extractJsonFromResponse<{ reply?: string; proposedActions?: unknown[] }>(text);
      const rawActions = Array.isArray(parsed.proposedActions) ? parsed.proposedActions : [];
      const validCats = new Set(MemoryCategorySchema.options);

      const sanitizedActions: ProposedAction[] = rawActions
        .map((rawAct: any, idx: number): ProposedAction | null => {
          const factText = String(rawAct?.payload?.memoryFactText || "").trim();
          if (!factText) return null;
          const rawCat = rawAct?.payload?.memoryFactCategory;
          const safeCat = validCats.has(rawCat) ? rawCat : "taste_preference";
          return {
            id: typeof rawAct?.id === "string" && rawAct.id ? rawAct.id : `act_mem_${Date.now()}_${idx}`,
            type: "add_memory_fact",
            title: typeof rawAct?.title === "string" && rawAct.title ? rawAct.title : "Memorizza preferenza",
            description:
              typeof rawAct?.description === "string" && rawAct.description
                ? rawAct.description
                : "Salva nei principi personali dell'IA",
            status: "pending",
            payload: {
              memoryFactText: factText,
              memoryFactCategory: safeCat,
            },
          };
        })
        .filter((a): a is ProposedAction => a !== null);

      return {
        reply:
          typeof parsed.reply === "string" && parsed.reply.trim()
            ? parsed.reply
            : "Ho notato la tua preferenza. Vuoi che la memorizzi?",
        proposedActions: sanitizedActions,
        success: true,
      };
    } catch (err) {
      console.error("[memorySpecialistFlow] Errore esecuzione subagente memoria:", err);
      return {
        reply: "Si è verificato un errore durante l'elaborazione della tua preferenza. Riprova tra poco.",
        proposedActions: [],
        success: false,
      };
    }
  }
);
