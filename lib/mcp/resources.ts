import { adminDb } from "@/lib/firebase-admin";
import { diffCalendarDays } from "@/lib/domain/dates";
import { getEffectiveExpiryDate } from "@/lib/domain/expiry";
import type { ResolvedMcpUser } from "./auth";
import { formatAdminTimestamp, resolvePantryId } from "./tools/helpers";

export const MCP_RESOURCES = [
  {
    uri: "pantry://current/inventory",
    name: "Inventario Dispensa Attuale",
    mimeType: "application/json",
    description: "Stato in tempo reale degli alimenti nella dispensa attiva",
  },
  {
    uri: "pantry://current/shopping-list",
    name: "Lista della Spesa Attuale",
    mimeType: "application/json",
    description: "Elenco articoli da acquistare per la dispensa attiva",
  },
] as const;

export function listMcpResources() {
  return { resources: MCP_RESOURCES };
}

export async function readMcpResource(uri: string, user: ResolvedMcpUser) {
  if (uri === "pantry://current/inventory") {
    const pantryId = resolvePantryId(user);
    const snap = await adminDb
      .collection("products")
      .where("productPantryId", "==", pantryId)
      .get();
    const now = new Date();

    const items = snap.docs.map((d) => {
      const data = d.data();
      const eff = getEffectiveExpiryDate(data);
      return {
        productId: d.id,
        name: data.productName,
        quantity: data.productQuantity ?? 0,
        unit: data.productUnitOfMeasure || "pz",
        category: data.productCategory || "Altro",
        isOpened: Boolean(data.isOpened || data.productOpenedAt),
        isFrozen: Boolean(data.isFrozen),
        expiryDate: formatAdminTimestamp(eff),
        daysToExpiry: eff ? diffCalendarDays(eff, now) : null,
      };
    });

    return {
      contents: [
        {
          uri,
          mimeType: "application/json",
          text: JSON.stringify({ pantryId, count: items.length, items }, null, 2),
        },
      ],
    };
  }

  if (uri === "pantry://current/shopping-list") {
    const pantryId = resolvePantryId(user);
    const snap = await adminDb
      .collection("shoppingListItems")
      .where("listItemPantryId", "==", pantryId)
      .get();

    const items = snap.docs.map((d) => {
      const data = d.data();
      return {
        itemId: d.id,
        name: data.listItemName,
        status: data.listItemStatus,
        note: data.listItemNote || null,
        productId: data.listItemProductId || null,
      };
    });

    return {
      contents: [
        {
          uri,
          mimeType: "application/json",
          text: JSON.stringify({ pantryId, count: items.length, items }, null, 2),
        },
      ],
    };
  }

  throw new Error(`Risorsa MCP non trovata: ${uri}`);
}
