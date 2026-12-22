import { adminDb } from "@/lib/firebase-admin";
import { diffCalendarDays } from "@/lib/domain/dates";
import { getEffectiveExpiryDate } from "@/lib/domain/expiry";
import type { ResolvedMcpUser } from "./auth";
import { loadUserDietaryContext, resolvePantryId } from "./tools/helpers";

export const MCP_PROMPTS = [
  {
    name: "pantry_audit",
    description:
      "Esegue un'ispezione approfondita della dispensa, evidenziando cibi aperti, scadenze e suggerendo un piano d'azione anti-spreco.",
  },
  {
    name: "meal_plan_from_pantry",
    description:
      "Pianifica i pasti dei prossimi giorni massimizzando l'impiego delle scorte attuali e riducendo gli sprechi.",
  },
] as const;

export function listMcpPrompts() {
  return { prompts: MCP_PROMPTS };
}

export async function getMcpPrompt(
  name: string,
  _args: Record<string, string> | undefined,
  user: ResolvedMcpUser
) {
  if (name !== "pantry_audit" && name !== "meal_plan_from_pantry") {
    throw new Error(`Prompt MCP non trovato: ${name}`);
  }

  const pantryId = resolvePantryId(user);
  const [productsSnap, dietaryContext] = await Promise.all([
    adminDb.collection("products").where("productPantryId", "==", pantryId).get(),
    loadUserDietaryContext(user.userId),
  ]);

  const now = new Date();
  const lines: string[] = [];

  productsSnap.forEach((d) => {
    const p = d.data();
    if ((p.productQuantity ?? 0) <= 0) return;
    const eff = getEffectiveExpiryDate(p);
    const days = eff ? diffCalendarDays(eff, now) : null;
    const flags: string[] = [];
    if (p.isFrozen) flags.push("CONGELATO");
    if (p.isOpened || p.productOpenedAt) flags.push("APERTO");
    const status = days !== null ? `scade tra ${days}g` : "senza scadenza";
    lines.push(
      `- ${p.productName} (${p.productQuantity} ${p.productUnitOfMeasure || "pz"}, ${status}${
        flags.length > 0 ? `, ${flags.join("/")}` : ""
      })`
    );
  });

  const inventoryBlock = lines.length > 0 ? lines.join("\n") : "Nessun prodotto disponibile.";

  if (name === "pantry_audit") {
    return {
      description: MCP_PROMPTS[0].description,
      messages: [
        {
          role: "user" as const,
          content: {
            type: "text" as const,
            text:
              `Esegui un audit anti-spreco della mia dispensa (${pantryId}).\n` +
              `Evidenzia prodotti scaduti, in scadenza entro 3 giorni e confezioni aperte, proponendo azioni concrete (consumare, cucinare, congelare).\n\n` +
              `INVENTARIO ATTUALE:\n${inventoryBlock}${dietaryContext ? `\n${dietaryContext}` : ""}`,
          },
        },
      ],
    };
  }

  return {
    description: MCP_PROMPTS[1].description,
    messages: [
      {
        role: "user" as const,
        content: {
          type: "text" as const,
          text:
            `Crea un piano pasti anti-spreco per i prossimi 3-5 giorni utilizzando prima gli ingredienti in scadenza ravvicinata dalla mia dispensa (${pantryId}).\n\n` +
            `INVENTARIO ATTUALE:\n${inventoryBlock}${dietaryContext ? `\n${dietaryContext}` : ""}`,
        },
      },
    ],
  };
}
