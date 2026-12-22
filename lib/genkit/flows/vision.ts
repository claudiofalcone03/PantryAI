import { z } from "genkit";
import { formatLocalISODate } from "@/lib/domain/dates";
import { ai, safeAiGenerate } from "../client";
import { extractJsonFromResponse } from "../json";
import type { DetectedProductItem } from "../types";

const ALLOWED_IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/webp", "image/heic"]);
const MAX_IMAGE_BYTES = Math.floor(4.5 * 1024 * 1024); // 4.5 MB

function normalizeImageMime(mime: string): string {
  const clean = mime.trim().toLowerCase();
  if (clean === "image/jpg") return "image/jpeg";
  return clean;
}

function estimateBase64Bytes(base64Body: string): number {
  const clean = base64Body.replace(/\s+/g, "");
  const padding = clean.endsWith("==") ? 2 : clean.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((clean.length * 3) / 4) - padding);
}

export const AnalyzeImageInputSchema = z.object({
  base64Image: z.string(),
  pantryCategories: z.array(z.string()).optional(),
});

export const AnalyzeImageOutputSchema = z.object({
  products: z.array(
    z.object({
      name: z.string(),
      category: z.string(),
      quantity: z.number(),
      expiryDate: z.string().nullable().optional(),
      shelfLifeDays: z.number().nullable().optional(),
      confidence: z.enum(["high", "medium", "low"]).optional(),
    })
  ),
  success: z.boolean(),
});

export const analyzeImageProductsFlow = ai.defineFlow(
  {
    name: "analyzeImageProductsFlow",
    inputSchema: AnalyzeImageInputSchema,
    outputSchema: AnalyzeImageOutputSchema,
  },
  async ({ base64Image, pantryCategories }) => {
    if (!base64Image || typeof base64Image !== "string" || !base64Image.trim()) {
      return { products: [], success: false };
    }

    const trimmed = base64Image.trim();

    // Difesa SSRF: blocca URL esterni o schemi file/ftp
    if (/^(https?:|file:|ftp:|\/\/)/i.test(trimmed)) {
      console.warn("[analyzeImageProductsFlow] Rilevato schema non consentito (possibile SSRF).");
      return { products: [], success: false };
    }

    let safeMime = "image/jpeg";
    let base64Body = trimmed;

    if (trimmed.startsWith("data:")) {
      const dataUrlMatch = /^data:([^;,]+);base64,([\s\S]*)$/i.exec(trimmed);
      if (!dataUrlMatch) {
        console.warn("[analyzeImageProductsFlow] Data URL malformato o non base64.");
        return { products: [], success: false };
      }
      safeMime = normalizeImageMime(dataUrlMatch[1] || "");
      base64Body = dataUrlMatch[2] || "";
    }

    if (!ALLOWED_IMAGE_MIMES.has(safeMime)) {
      console.warn(`[analyzeImageProductsFlow] MIME immagine non consentito: ${safeMime}`);
      return { products: [], success: false };
    }

    if (!base64Body || estimateBase64Bytes(base64Body) > MAX_IMAGE_BYTES) {
      console.warn("[analyzeImageProductsFlow] Payload immagine vuoto o oltre 4.5MB.");
      return { products: [], success: false };
    }

    const imageUrl = `data:${safeMime};base64,${base64Body}`;

    const safeCategories = (pantryCategories || [])
      .slice(0, 30)
      .map((c) => (typeof c === "string" ? c.replace(/[\r\n"\\`]/g, "").trim().slice(0, 40) : ""))
      .filter(Boolean);

    const catList =
      safeCategories.length > 0
        ? safeCategories.join(", ")
        : "Latticini, Carne, Pesce, Frutta, Verdura, Bevande, Dolci, Snack, Pasta, Surgelati, Altro";

    const todayStr = formatLocalISODate(new Date());

    const promptText = `Sei un assistente visivo culinario avanzato per la catalogazione della dispensa domestica.
Data odierna: ${todayStr}.
Analizza con accuratezza l'immagine fornita:
1. Rileva tutti i prodotti alimentari distinti visibili nell'inquadratura (fino a 8 alimenti).
2. Per ogni prodotto identificato:
   - "name": Nome chiaro ed esplicito in italiano (es. "Mele Golden", "Latte Intero", "Pasta Penne Rigate").
   - "category": La categoria più adatta scelta RIGOROSAMENTE tra: [${catList}]. Se non sicura, usa "Altro".
   - "quantity": Quantità stimata visibile come numero intero (default 1).
   - "expiryDate": Se su confezione o etichetta è stampata una data di scadenza (es. '15/10/26' o '15 OTT 2026'), convertila in 'YYYY-MM-DD' tenendo conto che oggi è ${todayStr}. Se non leggibile con chiarezza, inserisci null.
   - "shelfLifeDays": Per alimenti freschi/sfusi senza etichetta stampata (frutta, verdura, pane, carne fresca), stima i giorni consigliati di conservazione a temperatura corretta (es. 5, 7, 3). Altrimenti null.
   - "confidence": "high" | "medium" | "low".

Rispondi ESCLUSIVAMENTE con un oggetto JSON valido nella seguente struttura:
{
  "products": [
    {
      "name": "Nome",
      "category": "Categoria",
      "quantity": 1,
      "expiryDate": "YYYY-MM-DD" o null,
      "shelfLifeDays": 7 o null,
      "confidence": "high"
    }
  ]
}`;

    const messages = [
      {
        role: "user" as const,
        content: [{ media: { url: imageUrl, contentType: safeMime } }, { text: promptText }],
      },
    ];

    const { text } = await safeAiGenerate(
      { messages },
      { json: true, maxOutputTokens: 2048 }
    );
    if (!text) {
      return { products: [], success: false };
    }

    let rawList: Partial<DetectedProductItem>[] = [];
    try {
      const parsed = extractJsonFromResponse<
        { products?: Partial<DetectedProductItem>[] } | Partial<DetectedProductItem>[]
      >(text);
      rawList = Array.isArray(parsed) ? parsed : parsed.products || [];
    } catch (parseErr) {
      console.warn("[analyzeImageProductsFlow] Errore parsing JSON vision:", parseErr);
      return { products: [], success: false };
    }

    const allowedCategoriesMap = new Map(safeCategories.map((c) => [c.toLowerCase(), c]));

    const sanitizedProducts: DetectedProductItem[] = rawList.slice(0, 8).map((item) => {
      const rawCat = typeof item.category === "string" ? item.category.trim() : "";
      const resolvedCategory =
        safeCategories.length > 0
          ? allowedCategoriesMap.get(rawCat.toLowerCase()) || "Altro"
          : rawCat || "Altro";

      return {
        name:
          typeof item.name === "string" && item.name.trim()
            ? item.name.trim().slice(0, 100)
            : "Alimento rilevato",
        category: resolvedCategory,
        quantity:
          typeof item.quantity === "number" && Number.isFinite(item.quantity) && item.quantity > 0
            ? Math.min(999, Math.floor(item.quantity))
            : 1,
        expiryDate:
          typeof item.expiryDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item.expiryDate.trim())
            ? item.expiryDate.trim()
            : null,
        shelfLifeDays:
          typeof item.shelfLifeDays === "number" &&
          Number.isFinite(item.shelfLifeDays) &&
          item.shelfLifeDays > 0
            ? Math.min(3650, Math.floor(item.shelfLifeDays))
            : null,
        confidence:
          item.confidence === "high" || item.confidence === "medium" || item.confidence === "low"
            ? item.confidence
            : "medium",
      };
    });

    return {
      products: sanitizedProducts,
      success: sanitizedProducts.length > 0,
    };
  }
);
