import { z } from "genkit";
import { findPantryMatch, type MatchableProduct } from "@/lib/domain/ingredientMatcher";
import { ai, safeAiGenerate } from "../client";
import { extractJsonFromResponse } from "../json";
import type { ParsedVoiceItem, VoiceActionType } from "../types";

const ALLOWED_AUDIO_MIMES = new Set([
  "audio/webm",
  "audio/mp4",
  "audio/ogg",
  "audio/wav",
  "audio/aac",
  "audio/mpeg",
  "audio/mp3",
  "audio/m4a",
]);

const MAX_AUDIO_BYTES = 15 * 1024 * 1024; // 15MB

export const VoiceDictationInputSchema = z.object({
  audioBase64: z.string(),
  mimeType: z.string().optional().default("audio/webm"),
  contextMode: z
    .enum(["shopping_list", "inventory", "chat_message"])
    .optional()
    .default("shopping_list"),
  pantryCategories: z.array(z.string()).optional(),
  existingProducts: z
    .array(
      z.object({
        id: z.string().optional(),
        name: z.string(),
        quantity: z.number(),
        category: z.string().optional(),
        isOpened: z.boolean().optional(),
        isFrozen: z.boolean().optional(),
        unit: z.string().optional(),
      })
    )
    .optional(),
});

export const voiceDictationParserFlow = ai.defineFlow(
  {
    name: "voiceDictationParserFlow",
    inputSchema: VoiceDictationInputSchema,
    outputSchema: z.object({
      rawTranscript: z.string(),
      items: z.array(z.any()).optional(),
      success: z.boolean(),
    }),
  },
  async ({
    audioBase64,
    mimeType = "audio/webm",
    contextMode = "shopping_list",
    pantryCategories,
    existingProducts,
  }) => {
    if (!audioBase64 || typeof audioBase64 !== "string" || !audioBase64.trim()) {
      return { rawTranscript: "", items: [], success: false };
    }

    // Difesa SSRF: blocca URL esterni o schemi non-data
    if (/^(https?:|file:|ftp:|\/\/)/i.test(audioBase64.trim())) {
      console.warn("Rilevato schema non consentito in audioBase64 (possibile tentativo SSRF).");
      return { rawTranscript: "", items: [], success: false };
    }

    // Difesa Resource Exhaustion: Max 15MB
    if (audioBase64.length > MAX_AUDIO_BYTES) {
      console.warn("Payload audio eccede la dimensione massima consentita (15MB).");
      return { rawTranscript: "", items: [], success: false };
    }

    const baseMime = (mimeType || "").split(";")[0]?.trim().toLowerCase() || "";
    const safeMime = ALLOWED_AUDIO_MIMES.has(baseMime) ? baseMime : "audio/webm";

    let audioDataUrl = audioBase64.trim();
    if (!audioDataUrl.startsWith("data:")) {
      audioDataUrl = `data:${safeMime};base64,${audioDataUrl}`;
    }

    const safeCategories = (pantryCategories || [])
      .slice(0, 30)
      .map((c) => (typeof c === "string" ? c.replace(/[\r\n"\\`]/g, "").trim().slice(0, 40) : ""))
      .filter(Boolean);

    const catList =
      safeCategories.length > 0
        ? safeCategories.join(", ")
        : "Latticini, Carne, Pesce, Frutta, Verdura, Bevande, Dolci, Snack, Pasta, Surgelati, Altro";

    // Sanitizza l'intero inventario per il post-matching deterministico (senza troncamento a 50)
    const allSafeProducts = (existingProducts || [])
      .map((p) => ({
        id: typeof p.id === "string" ? p.id.trim().slice(0, 80) : "",
        name:
          typeof p.name === "string"
            ? p.name.replace(/[\r\n"\\`]/g, "").trim().slice(0, 80)
            : "",
        quantity: typeof p.quantity === "number" && Number.isFinite(p.quantity) ? p.quantity : 0,
        category: typeof p.category === "string" ? p.category.slice(0, 40) : "Altro",
        isOpened: !!p.isOpened,
        isFrozen: !!p.isFrozen,
      }))
      .filter((p) => p.id && p.name);

    // Nel prompt esponiamo fino a 50 prodotti per contenere i token
    const promptProducts = allSafeProducts.slice(0, 50);

    const existingProductsPromptBlock =
      promptProducts.length > 0
        ? `\nPRODOTTI ATTUALMENTE GIÀ PRESENTI NELLA DISPENSA:\n${promptProducts
            .map(
              (p) =>
                `- [ID: "${p.id}", Nome: "${p.name}", Quantità: ${p.quantity}, Categoria: "${p.category}"${
                  p.isFrozen ? ", Congelato" : ""
                }${p.isOpened ? ", Aperto" : ""}]`
            )
            .join("\n")}\n`
        : "";

    let promptInstruction = "";
    if (contextMode === "chat_message") {
      promptInstruction = `Ascolta con attenzione la registrazione audio e trascrivi fedelmente ed esattamente ciò che è stato detto in lingua italiana.
Rispondi RIGOROSAMENTE con un oggetto JSON valido:
{
  "transcript": "Testo trascritto"
}`;
    } else {
      promptInstruction = `Ascolta attentamente la registrazione audio, in cui l'utente sta pronunciando comandi vocali o dettando alimenti per la propria dispensa o spesa.
${existingProductsPromptBlock}
1. Trascrivi fedelmente il testo pronunciato nel campo "transcript".
2. Riconosci ed estrai la lista di tutti gli alimenti o comandi menzionati nel campo "items". Per ciascun elemento:
   - "name": Nome chiaro ed esplicito del prodotto (es. "Latte intero", "Spaghetti", "Carne macinata", "Uova").
   - "quantity": Quantità numerica intera pronunciata (es. 'due litri' o 'due confezioni' -> 2; se non specificata -> 1).
   - "category": Assegna la categoria più opportuna scegliendo ESCLUSIVAMENTE tra: [${catList}]. Se incerta -> "Altro".
   - "action": Determina l'azione esatta in base al verbo o all'intento pronunciato:
     * APERTURA PRODOTTO: Se l'utente dice 'ho aperto', 'apri', 'stappato', 'aperto il...' -> "open_item"
     * CONGELAMENTO: Se l'utente dice 'congela', 'metti nel congelatore', 'metti in freezer', 'surgela' -> "freeze_item" (puoi indicare "monthsDuration": 3 o il numero di mesi detto)
     * SCONGELAMENTO: Se l'utente dice 'scongela', 'tira fuori dal freezer' -> "unfreeze_item"
     * CONSUMO / FINITO: Se l'utente dice 'ho consumato', 'abbiamo finito', 'ho mangiato', 'finito', 'terminato', 'buttato', 'rimuovi' -> "consume_item"
     * AGGIUNTA ALLA SPESA: Se l'utente dice 'compra', 'segna nella spesa', 'metti nella lista spesa', 'serve comprare' o se la pagina attiva è la lista spesa -> "add_to_shopping_list"
     * AGGIORNAMENTO / AGGIUNTA IN DISPENSA:
       - Se l'alimento corrisponde a un prodotto GIÀ PRESENTE nella dispensa sopra -> "update_quantity", con "newTotalQuantity": <quantità attuale + quantità pronunciata>
       - Se l'alimento NON è presente nella dispensa sopra -> "create_new", con "newTotalQuantity": <quantità pronunciata>

   - Se l'azione riguarda un prodotto presente nella lista sopra ("open_item", "freeze_item", "unfreeze_item", "consume_item", "update_quantity"):
     imposta "matchedProductId": "<ID esatto del prodotto nella lista>",
     "matchedProductName": "<Nome esatto del prodotto nella lista>",
     "existingQuantity": <quantità attuale nella lista>

Rispondi RIGOROSAMENTE con un oggetto JSON valido:
{
  "transcript": "Testo trascritto",
  "items": [
    {
      "name": "Nome alimento",
      "quantity": 1,
      "category": "Categoria",
      "action": "open_item" | "freeze_item" | "unfreeze_item" | "consume_item" | "add_to_shopping_list" | "update_quantity" | "create_new",
      "matchedProductId": "id_del_prodotto",
      "matchedProductName": "nome_esistente",
      "existingQuantity": 1,
      "newTotalQuantity": 2,
      "monthsDuration": 3
    }
  ]
}`;
    }

    const messages = [
      {
        role: "user" as const,
        content: [
          { media: { url: audioDataUrl, contentType: safeMime } },
          { text: promptInstruction },
        ],
      },
    ];

    const { text } = await safeAiGenerate(
      { messages },
      { json: true, maxOutputTokens: 2048 }
    );
    if (!text) {
      return { rawTranscript: "", items: [], success: false };
    }

    let transcript = "";
    let rawItems: Partial<ParsedVoiceItem>[] = [];

    try {
      const parsed = extractJsonFromResponse<{
        transcript?: string;
        items?: Partial<ParsedVoiceItem>[];
      }>(text);
      transcript = typeof parsed.transcript === "string" ? parsed.transcript.trim().slice(0, 1000) : "";
      rawItems = Array.isArray(parsed.items) ? parsed.items.slice(0, 20) : [];
    } catch {
      transcript = text.replace(/```(?:json)?/gi, "").replace(/```/g, "").trim().slice(0, 1000);
    }

    const validActions = new Set<VoiceActionType>([
      "create_new",
      "update_quantity",
      "open_item",
      "freeze_item",
      "unfreeze_item",
      "consume_item",
      "add_to_shopping_list",
    ]);

    // Prepara una sola volta l'intero inventario per findPantryMatch (nessun .includes() grezzo)
    const matchableInventory: Array<MatchableProduct & { _ref: (typeof allSafeProducts)[number] }> =
      allSafeProducts.map((p) => ({
        productId: p.id,
        productName: p.name,
        _ref: p,
      }));
    const productsById = new Map(allSafeProducts.map((p) => [p.id, p]));

    const items: ParsedVoiceItem[] = rawItems.map((it) => {
      const rawName = typeof it.name === "string" ? it.name.trim().slice(0, 100) : "Alimento";
      const rawQty =
        typeof it.quantity === "number" && Number.isFinite(it.quantity) && it.quantity > 0
          ? Math.min(999, Math.floor(it.quantity))
          : 1;
      let rawCategory = typeof it.category === "string" ? it.category.trim().slice(0, 40) : "Altro";
      if (safeCategories.length > 0 && !safeCategories.includes(rawCategory)) {
        rawCategory = "Altro";
      }

      let action: VoiceActionType = validActions.has(it.action as VoiceActionType)
        ? (it.action as VoiceActionType)
        : contextMode === "shopping_list"
        ? "add_to_shopping_list"
        : "create_new";

      let matchedId = typeof it.matchedProductId === "string" ? it.matchedProductId.trim() : undefined;
      let matchedName: string | undefined = undefined;
      let existingQty: number | undefined = undefined;
      let totalQty =
        typeof it.newTotalQuantity === "number" && Number.isFinite(it.newTotalQuantity)
          ? it.newTotalQuantity
          : rawQty;
      const monthsDuration =
        typeof it.monthsDuration === "number" && Number.isFinite(it.monthsDuration) && it.monthsDuration > 0
          ? Math.min(24, Math.floor(it.monthsDuration))
          : 3;

      if (allSafeProducts.length > 0) {
        // Post-matching deterministico sull'INTERO inventario tramite findPantryMatch (protetto dieteticamente)
        const pantryMatch = findPantryMatch(rawName, matchableInventory);
        const found =
          (pantryMatch.matched && pantryMatch.matchedProduct?._ref) ||
          (matchedId ? productsById.get(matchedId) : undefined);

        if (found) {
          matchedId = found.id;
          matchedName = found.name;
          existingQty = found.quantity;
          rawCategory = found.category || rawCategory;

          if (action === "create_new" && contextMode === "inventory") {
            action = "update_quantity";
            totalQty = found.quantity + rawQty;
          } else if (action === "update_quantity") {
            totalQty = found.quantity + rawQty;
          } else if (action === "consume_item") {
            totalQty = Math.max(0, found.quantity - rawQty);
          }
        } else {
          // Reset esplicito per impedire ID allucinati dal modello
          matchedId = undefined;
          matchedName = undefined;
          existingQty = undefined;
          if (action === "update_quantity") {
            action = contextMode === "shopping_list" ? "add_to_shopping_list" : "create_new";
          }
        }
      } else {
        matchedId = undefined;
      }

      return {
        name: rawName || "Alimento",
        quantity: rawQty,
        category: rawCategory,
        action,
        matchedProductId: matchedId,
        matchedProductName: matchedName,
        existingQuantity: existingQty,
        newTotalQuantity: totalQty,
        monthsDuration,
      };
    });

    return {
      rawTranscript: transcript,
      items: contextMode !== "chat_message" ? items : undefined,
      success: true,
    };
  }
);
