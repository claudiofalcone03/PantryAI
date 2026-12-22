import { adminDb } from "@/lib/firebase-admin";
import { FieldValue } from "firebase-admin/firestore";
import type { ResolvedMcpUser } from "../auth";
import {
  assertShoppingItemAccess,
  commitAdminBatchOps,
  resolvePantryId,
  type McpToolDefinition,
} from "./helpers";

export const SHOPPING_TOOLS: McpToolDefinition[] = [
  {
    name: "shopping_list_get",
    description: "Recupera gli articoli della lista della spesa per la dispensa attiva.",
    inputSchema: {
      type: "object",
      properties: {
        pantry_id: { type: "string" },
        status: { type: "string", enum: ["toBuy", "reserved", "purchased", "all"] },
      },
    },
  },
  {
    name: "shopping_list_add",
    description: "Aggiunge un elemento alla lista della spesa (con verifica ownership su product_id).",
    inputSchema: {
      type: "object",
      properties: {
        pantry_id: { type: "string" },
        name: { type: "string" },
        product_id: { type: "string" },
        note: { type: "string" },
      },
      required: ["name"],
    },
  },
  {
    name: "shopping_list_set_status",
    description: "Modifica lo stato di un articolo nella lista della spesa ('toBuy', 'reserved', 'purchased').",
    inputSchema: {
      type: "object",
      properties: {
        item_id: { type: "string" },
        status: { type: "string", enum: ["toBuy", "reserved", "purchased"] },
        user_name: { type: "string" },
      },
      required: ["item_id", "status"],
    },
  },
  {
    name: "shopping_list_checkout",
    description: "Finalizza gli articoli 'purchased', incrementandoli/inserendoli nell'inventario.",
    inputSchema: {
      type: "object",
      properties: {
        pantry_id: { type: "string" },
      },
    },
  },
  {
    name: "shopping_list_remove",
    description: "Rimuove un articolo dalla lista della spesa scollegando il prodotto associato.",
    inputSchema: {
      type: "object",
      properties: {
        item_id: { type: "string" },
      },
      required: ["item_id"],
    },
  },
];

export async function handleShoppingTool(
  toolName: string,
  args: Record<string, any>,
  user: ResolvedMcpUser
): Promise<{ text: string } | null> {
  switch (toolName) {
    case "shopping_list_get": {
      const pantryId = resolvePantryId(user, args.pantry_id);
      const snap = await adminDb
        .collection("shoppingListItems")
        .where("listItemPantryId", "==", pantryId)
        .get();

      const statusFilter =
        args.status === "toBuy" || args.status === "reserved" || args.status === "purchased"
          ? args.status
          : null;

      const items = snap.docs
        .map((docSnap) => {
          const d = docSnap.data();
          return {
            itemId: docSnap.id,
            name: d.listItemName,
            status: d.listItemStatus,
            note: d.listItemNote || null,
            reservedBy: d.listItemReservedBy || null,
            purchasedBy: d.listItemPurchasedBy || null,
            productId: d.listItemProductId || null,
          };
        })
        .filter((it) => !statusFilter || it.status === statusFilter);

      return { text: JSON.stringify({ count: items.length, items }, null, 2) };
    }

    case "shopping_list_add": {
      const pantryId = resolvePantryId(user, args.pantry_id);
      const name = String(args.name || "").trim();
      if (!name) throw new Error("Nome articolo obbligatorio.");
      const productId = args.product_id ? String(args.product_id).trim() : null;

      const newRef = adminDb.collection("shoppingListItems").doc();
      const itemData: Record<string, unknown> = {
        listItemId: newRef.id,
        listItemPantryId: pantryId,
        listItemName: name,
        listItemStatus: "toBuy",
        listItemNote: typeof args.note === "string" && args.note.trim() ? args.note.trim() : null,
        listItemCreatedAt: FieldValue.serverTimestamp(),
        listItemUpdatedAt: FieldValue.serverTimestamp(),
      };

      const batch = adminDb.batch();

      // Fix IDOR: verifica che il prodotto esista e appartenga esattamente alla stessa dispensa
      if (productId) {
        const prodRef = adminDb.collection("products").doc(productId);
        const prodSnap = await prodRef.get();
        if (!prodSnap.exists) {
          throw new Error(`Prodotto collegato non trovato: ${productId}`);
        }
        if (prodSnap.data()?.productPantryId !== pantryId) {
          throw new Error("Permesso negato: il prodotto appartiene a un'altra dispensa.");
        }
        itemData.listItemProductId = productId;
        batch.update(prodRef, {
          addToShoppingList: true,
          productShoppingListItemId: newRef.id,
          productUpdatedAt: FieldValue.serverTimestamp(),
        });
      }

      batch.set(newRef, itemData);
      await batch.commit();

      return { text: `Articolo '${name}' aggiunto alla lista della spesa (ID: ${newRef.id}).` };
    }

    case "shopping_list_set_status": {
      const { ref } = await assertShoppingItemAccess(args.item_id, user);
      const status = args.status as "toBuy" | "reserved" | "purchased";
      if (status !== "toBuy" && status !== "reserved" && status !== "purchased") {
        throw new Error(`Stato non valido: ${String(args.status)}`);
      }
      const userName = args.user_name || user.userName || user.userEmail || "Membro";

      const updates: Record<string, unknown> = {
        listItemStatus: status,
        listItemUpdatedAt: FieldValue.serverTimestamp(),
      };

      if (status === "reserved") {
        updates.listItemReservedBy = userName;
        updates.listItemReservedAt = FieldValue.serverTimestamp();
        updates.listItemPurchasedBy = null;
        updates.listItemPurchasedAt = null;
      } else if (status === "purchased") {
        updates.listItemPurchasedBy = userName;
        updates.listItemPurchasedAt = FieldValue.serverTimestamp();
      } else {
        updates.listItemReservedBy = null;
        updates.listItemReservedAt = null;
        updates.listItemPurchasedBy = null;
        updates.listItemPurchasedAt = null;
      }

      await ref.update(updates);
      return { text: `Stato articolo aggiornato a '${status}' (${userName}).` };
    }

    case "shopping_list_checkout": {
      const pantryId = resolvePantryId(user, args.pantry_id);
      const purchasedSnap = await adminDb
        .collection("shoppingListItems")
        .where("listItemPantryId", "==", pantryId)
        .where("listItemStatus", "==", "purchased")
        .get();

      if (purchasedSnap.empty) {
        return { text: "Nessun articolo contrassegnato come 'purchased' da finalizzare." };
      }

      const ops: Array<(batch: FirebaseFirestore.WriteBatch) => void> = [];
      const processed: string[] = [];

      for (const docSnap of purchasedSnap.docs) {
        const item = docSnap.data();
        processed.push(item.listItemName);

        if (item.listItemProductId) {
          const prodRef = adminDb.collection("products").doc(item.listItemProductId);
          const prodSnap = await prodRef.get();
          if (prodSnap.exists && prodSnap.data()?.productPantryId === pantryId) {
            const curQty = Number(prodSnap.data()?.productQuantity ?? 0);
            ops.push((batch) =>
              batch.update(prodRef, {
                productQuantity: curQty + 1,
                addToShoppingList: false,
                productShoppingListItemId: null,
                productUpdatedAt: FieldValue.serverTimestamp(),
              })
            );
          }
        } else {
          const newProdRef = adminDb.collection("products").doc();
          ops.push((batch) =>
            batch.set(newProdRef, {
              productId: newProdRef.id,
              productPantryId: pantryId,
              productName: item.listItemName,
              productQuantity: 1,
              productUnitOfMeasure: "pz",
              productCategory: "Altro",
              addToShoppingList: false,
              productCreatedAt: FieldValue.serverTimestamp(),
              productUpdatedAt: FieldValue.serverTimestamp(),
            })
          );
        }

        ops.push((batch) => batch.delete(docSnap.ref));
      }

      await commitAdminBatchOps(ops);
      return {
        text: `Spesa completata! ${processed.length} articoli archiviati e reinseriti in dispensa: ${processed.join(", ")}.`,
      };
    }

    case "shopping_list_remove": {
      const { ref, data } = await assertShoppingItemAccess(args.item_id, user);
      const ops: Array<(batch: FirebaseFirestore.WriteBatch) => void> = [];

      if (data.listItemProductId) {
        const prodRef = adminDb.collection("products").doc(data.listItemProductId);
        const prodSnap = await prodRef.get();
        if (prodSnap.exists && prodSnap.data()?.productPantryId === data.listItemPantryId) {
          ops.push((batch) =>
            batch.update(prodRef, {
              addToShoppingList: false,
              productShoppingListItemId: null,
              productUpdatedAt: FieldValue.serverTimestamp(),
            })
          );
        }
      }

      ops.push((batch) => batch.delete(ref));
      await commitAdminBatchOps(ops);

      return { text: `Articolo ${ref.id} rimosso dalla lista della spesa.` };
    }

    default:
      return null;
  }
}
