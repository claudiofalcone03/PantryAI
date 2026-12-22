import { adminDb } from "@/lib/firebase-admin";
import { Timestamp, FieldValue } from "firebase-admin/firestore";
import { addMonthsClamped, diffCalendarDays } from "@/lib/domain/dates";
import {
  buildZeroQuantityResetPatch,
  classifyConsumptionResolution,
  getEffectiveExpiryDate,
} from "@/lib/domain/expiry";
import { getIsoWeekInfo } from "@/lib/domain/dates";
import type { ResolvedMcpUser } from "../auth";
import {
  assertProductAccess,
  commitAdminBatchOps,
  formatAdminTimestamp,
  getEffectiveDaysLeft,
  parseIsoDateSafe,
  resolvePantryId,
  type McpToolDefinition,
} from "./helpers";

export const INVENTORY_TOOLS: McpToolDefinition[] = [
  {
    name: "pantry_get_summary",
    description:
      "Restituisce una panoramica quantitativa della dispensa attiva: articoli totali, scadenze a 3/7 giorni, prodotti esauriti, aperti, congelati e articoli in lista spesa.",
    inputSchema: {
      type: "object",
      properties: {
        pantry_id: { type: "string", description: "ID opzionale della dispensa" },
      },
    },
  },
  {
    name: "pantry_export_all_data",
    description:
      "Esporta un dump JSON completo della dispensa attiva: metadati, inventario, lista spesa, piano pasti settimanale, ricette e storico.",
    inputSchema: {
      type: "object",
      properties: {
        pantry_id: { type: "string" },
        include_recipes: { type: "boolean" },
        include_meal_plans: { type: "boolean" },
        include_history: { type: "boolean" },
      },
    },
  },
  {
    name: "pantry_list_items",
    description:
      "Elenca e cerca gli alimenti presenti in dispensa con filtri per nome, categoria, giorni alla scadenza, stato aperto o congelato.",
    inputSchema: {
      type: "object",
      properties: {
        pantry_id: { type: "string" },
        query: { type: "string" },
        category: { type: "string" },
        only_expiring_days: { type: "number" },
        only_opened: { type: "boolean" },
        only_frozen: { type: "boolean" },
        limit: { type: "number" },
      },
    },
  },
  {
    name: "pantry_get_item",
    description: "Recupera i dettagli completi di un singolo prodotto tramite productId.",
    inputSchema: {
      type: "object",
      properties: {
        product_id: { type: "string" },
        item_id: { type: "string" },
      },
    },
  },
  {
    name: "pantry_add_item",
    description:
      "Aggiunge un alimento all'inventario o ne incrementa la quantità se già presente.",
    inputSchema: {
      type: "object",
      properties: {
        pantry_id: { type: "string" },
        name: { type: "string" },
        quantity: { type: "number" },
        unit: { type: "string" },
        category: { type: "string" },
        expiry_date: { type: "string", description: "YYYY-MM-DD" },
        shelf_life_days: { type: "number" },
        barcode: { type: "string" },
        update_if_exists: { type: "boolean" },
      },
      required: ["name"],
    },
  },
  {
    name: "pantry_update_item",
    description: "Aggiorna dettagli o quantità di un prodotto esistente.",
    inputSchema: {
      type: "object",
      properties: {
        product_id: { type: "string" },
        item_id: { type: "string" },
        name: { type: "string" },
        quantity: { type: "number" },
        unit: { type: "string" },
        category: { type: "string" },
        expiry_date: { type: "string", description: "YYYY-MM-DD o null" },
        shelf_life_days: { type: "number" },
      },
    },
  },
  {
    name: "pantry_open_item",
    description: "Contrassegna un alimento come aperto calcolando la scadenza post-apertura.",
    inputSchema: {
      type: "object",
      properties: {
        product_id: { type: "string" },
        item_id: { type: "string" },
        shelf_life_days: { type: "number" },
      },
    },
  },
  {
    name: "pantry_freeze_item",
    description: "Contrassegna un alimento come congelato nel freezer estendendo la scadenza.",
    inputSchema: {
      type: "object",
      properties: {
        product_id: { type: "string" },
        item_id: { type: "string" },
        months: { type: "number" },
        custom_expiry_date: { type: "string", description: "YYYY-MM-DD" },
      },
    },
  },
  {
    name: "pantry_unfreeze_item",
    description:
      "Scongela un alimento dal freezer ('consume_soon' entro ore o 'restore_original').",
    inputSchema: {
      type: "object",
      properties: {
        product_id: { type: "string" },
        item_id: { type: "string" },
        mode: { type: "string", enum: ["consume_soon", "restore_original"] },
        hours_to_consume: { type: "number" },
      },
    },
  },
  {
    name: "pantry_consume_item",
    description:
      "Consuma o scarta una quantità di prodotto registrando l'evento nello storico anti-spreco.",
    inputSchema: {
      type: "object",
      properties: {
        product_id: { type: "string" },
        item_id: { type: "string" },
        quantity: { type: "number" },
        resolution: { type: "string", enum: ["consumed", "rescued", "wasted", "auto"] },
      },
    },
  },
  {
    name: "pantry_delete_item",
    description: "Elimina un alimento dall'inventario scollegando eventuali voci spesa.",
    inputSchema: {
      type: "object",
      properties: {
        product_id: { type: "string" },
        item_id: { type: "string" },
      },
    },
  },
];

export async function handleInventoryTool(
  toolName: string,
  args: Record<string, any>,
  user: ResolvedMcpUser
): Promise<{ text: string } | null> {
  const getId = () => String(args.product_id || args.item_id || "").trim();

  switch (toolName) {
    case "pantry_get_summary": {
      const pantryId = resolvePantryId(user, args.pantry_id);
      const now = new Date();

      const [productsSnap, shoppingSnap] = await Promise.all([
        adminDb.collection("products").where("productPantryId", "==", pantryId).get(),
        adminDb
          .collection("shoppingListItems")
          .where("listItemPantryId", "==", pantryId)
          .where("listItemStatus", "==", "toBuy")
          .get(),
      ]);

      let totalProducts = 0;
      let zeroStock = 0;
      let expiring3Days = 0;
      let expiring7Days = 0;
      let openedCount = 0;
      let frozenCount = 0;

      productsSnap.forEach((docSnap) => {
        totalProducts++;
        const data = docSnap.data();
        if ((data.productQuantity ?? 0) <= 0) zeroStock++;
        if (data.isOpened || data.productOpenedAt) openedCount++;
        if (data.isFrozen) frozenCount++;

        const daysLeft = getEffectiveDaysLeft(data, now);
        if (daysLeft !== null) {
          if (daysLeft <= 3) expiring3Days++;
          if (daysLeft <= 7) expiring7Days++;
        }
      });

      return {
        text: JSON.stringify(
          {
            pantryId,
            totaleProdottiInGiacenza: totalProducts,
            prodottiEsauriti: zeroStock,
            prodottiAperti: openedCount,
            prodottiCongelatiNelFreezer: frozenCount,
            prodottiInScadenzaEntro3Giorni: expiring3Days,
            prodottiInScadenzaEntro7Giorni: expiring7Days,
            articoliDaComprareInSpesa: shoppingSnap.size,
          },
          null,
          2
        ),
      };
    }

    case "pantry_export_all_data": {
      const pantryId = resolvePantryId(user, args.pantry_id);
      const includeRecipes = args.include_recipes !== false;
      const includeMealPlans = args.include_meal_plans !== false;
      const includeHistory = args.include_history !== false;
      const weekInfo = getIsoWeekInfo();

      const [pantrySnap, productsSnap, shoppingSnap] = await Promise.all([
        adminDb.collection("pantries").doc(pantryId).get(),
        adminDb.collection("products").where("productPantryId", "==", pantryId).get(),
        adminDb.collection("shoppingListItems").where("listItemPantryId", "==", pantryId).get(),
      ]);

      const exportData: Record<string, unknown> = {
        pantryId,
        pantry: pantrySnap.exists ? pantrySnap.data() : null,
        products: productsSnap.docs.map((d) => ({ ...d.data(), productId: d.id })),
        shoppingListItems: shoppingSnap.docs.map((d) => ({ ...d.data(), listItemId: d.id })),
      };

      if (includeRecipes) {
        const [userRecs, sharedRecs] = await Promise.all([
          adminDb.collection("users").doc(user.userId).collection("recipes").get(),
          adminDb.collection("pantries").doc(pantryId).collection("sharedRecipes").get(),
        ]);
        exportData.recipes = {
          personal: userRecs.docs.map((d) => ({ ...d.data(), recipeId: d.id })),
          shared: sharedRecs.docs.map((d) => ({ ...d.data(), recipeId: d.id })),
        };
      }

      if (includeMealPlans) {
        const planSnap = await adminDb
          .collection("users")
          .doc(user.userId)
          .collection("mealPlans")
          .doc(weekInfo.weekId)
          .get();
        exportData.currentWeekMealPlan = planSnap.exists ? planSnap.data() : null;
      }

      if (includeHistory) {
        const histSnap = await adminDb
          .collection("pantries")
          .doc(pantryId)
          .collection("history")
          .orderBy("resolvedAt", "desc")
          .limit(100)
          .get();
        exportData.history = histSnap.docs.map((d) => ({ ...d.data(), logId: d.id }));
      }

      return { text: JSON.stringify(exportData, null, 2) };
    }

    case "pantry_list_items": {
      const pantryId = resolvePantryId(user, args.pantry_id);
      const snap = await adminDb
        .collection("products")
        .where("productPantryId", "==", pantryId)
        .get();

      const now = new Date();
      let items = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        const effDate = getEffectiveExpiryDate(d);
        const daysToExpiry = effDate ? diffCalendarDays(effDate, now) : null;

        return {
          productId: docSnap.id,
          name: d.productName,
          quantity: d.productQuantity ?? 0,
          unit: d.productUnitOfMeasure || "pz",
          category: d.productCategory || "Altro",
          expiryDate: formatAdminTimestamp(d.expiryDateProduct),
          isOpened: Boolean(d.isOpened || d.productOpenedAt),
          openedExpiryDate: formatAdminTimestamp(d.productOpenedExpiryAt),
          isFrozen: Boolean(d.isFrozen),
          frozenExpiryDate: formatAdminTimestamp(d.productFrozenExpiryAt),
          frozenAt: formatAdminTimestamp(d.productFrozenAt),
          effectiveDaysToExpiry: daysToExpiry,
          barcode: d.productBarcode || null,
        };
      });

      if (typeof args.query === "string" && args.query.trim()) {
        const q = args.query.toLowerCase().trim();
        items = items.filter((it) => String(it.name || "").toLowerCase().includes(q));
      }
      if (typeof args.category === "string" && args.category.trim()) {
        const cat = args.category.toLowerCase().trim();
        items = items.filter((it) => String(it.category || "").toLowerCase() === cat);
      }
      if (args.only_opened) {
        items = items.filter((it) => it.isOpened);
      }
      if (args.only_frozen) {
        items = items.filter((it) => it.isFrozen);
      }
      if (typeof args.only_expiring_days === "number") {
        items = items.filter(
          (it) =>
            it.effectiveDaysToExpiry !== null &&
            it.effectiveDaysToExpiry <= args.only_expiring_days
        );
      }

      items.sort((a, b) => {
        if (a.effectiveDaysToExpiry === null) return 1;
        if (b.effectiveDaysToExpiry === null) return -1;
        return a.effectiveDaysToExpiry - b.effectiveDaysToExpiry;
      });

      const maxLimit =
        typeof args.limit === "number" && args.limit > 0 ? Math.min(200, Math.floor(args.limit)) : 100;
      const sliced = items.slice(0, maxLimit);

      return { text: JSON.stringify({ count: sliced.length, items: sliced }, null, 2) };
    }

    case "pantry_get_item": {
      const { snap, data } = await assertProductAccess(getId(), user);
      return {
        text: JSON.stringify(
          {
            productId: snap.id,
            pantryId: data.productPantryId,
            name: data.productName,
            quantity: data.productQuantity ?? 0,
            unit: data.productUnitOfMeasure || "pz",
            category: data.productCategory || "Altro",
            expiryDate: formatAdminTimestamp(data.expiryDateProduct),
            isOpened: Boolean(data.isOpened || data.productOpenedAt),
            openedAt: formatAdminTimestamp(data.productOpenedAt),
            openedExpiryDate: formatAdminTimestamp(data.productOpenedExpiryAt),
            isFrozen: Boolean(data.isFrozen),
            frozenAt: formatAdminTimestamp(data.productFrozenAt),
            frozenExpiryDate: formatAdminTimestamp(data.productFrozenExpiryAt),
            shelfLifeDays: data.shelfLifeDays ?? null,
            barcode: data.productBarcode || null,
            addToShoppingList: Boolean(data.addToShoppingList),
          },
          null,
          2
        ),
      };
    }

    case "pantry_add_item": {
      const pantryId = resolvePantryId(user, args.pantry_id);
      const name = String(args.name || "").trim();
      if (!name) throw new Error("Nome alimento obbligatorio.");

      const quantityToAdd = Number(args.quantity ?? 1);
      if (!Number.isFinite(quantityToAdd) || quantityToAdd < 0) {
        throw new Error("La quantità deve essere un numero non negativo.");
      }

      const expiryTs = args.expiry_date
        ? Timestamp.fromDate(parseIsoDateSafe(args.expiry_date))
        : null;
      const shouldUpdateIfExists = args.update_if_exists !== false;

      if (shouldUpdateIfExists) {
        const existingSnap = await adminDb
          .collection("products")
          .where("productPantryId", "==", pantryId)
          .where("productName", "==", name)
          .limit(1)
          .get();

        if (!existingSnap.empty) {
          const existingDoc = existingSnap.docs[0]!;
          const currentQty = existingDoc.data().productQuantity ?? 0;
          const newQty = currentQty + quantityToAdd;

          const updatePayload: Record<string, unknown> = {
            productQuantity: newQty,
            productUpdatedAt: FieldValue.serverTimestamp(),
          };
          if (newQty <= 0) {
            Object.assign(updatePayload, buildZeroQuantityResetPatch());
          } else if (expiryTs) {
            updatePayload.expiryDateProduct = expiryTs;
          }
          if (args.unit) updatePayload.productUnitOfMeasure = String(args.unit);
          if (args.category) updatePayload.productCategory = String(args.category);

          await existingDoc.ref.update(updatePayload);
          return {
            text: `Prodotto '${name}' aggiornato: quantità da ${currentQty} a ${newQty}. (ID: ${existingDoc.id})`,
          };
        }
      }

      const newRef = adminDb.collection("products").doc();
      const isZero = quantityToAdd <= 0;
      const productDoc: Record<string, unknown> = {
        productId: newRef.id,
        productPantryId: pantryId,
        productName: name,
        ...(isZero
          ? buildZeroQuantityResetPatch()
          : {
              productQuantity: quantityToAdd,
              expiryDateProduct: expiryTs,
            }),
        productUnitOfMeasure: args.unit ? String(args.unit) : "pz",
        productCategory: args.category ? String(args.category) : "Altro",
        shelfLifeDays:
          typeof args.shelf_life_days === "number" && args.shelf_life_days > 0
            ? args.shelf_life_days
            : null,
        productBarcode: args.barcode ? String(args.barcode) : null,
        addToShoppingList: false,
        productCreatedAt: FieldValue.serverTimestamp(),
        productUpdatedAt: FieldValue.serverTimestamp(),
      };

      await newRef.set(productDoc);
      return {
        text: `Nuovo alimento '${name}' aggiunto all'inventario (Quantità: ${quantityToAdd} ${productDoc.productUnitOfMeasure}, ID: ${newRef.id}).`,
      };
    }

    case "pantry_update_item": {
      const { ref } = await assertProductAccess(getId(), user);
      const updates: Record<string, unknown> = {
        productUpdatedAt: FieldValue.serverTimestamp(),
      };

      if (args.name !== undefined) updates.productName = String(args.name).trim();
      if (args.unit !== undefined) updates.productUnitOfMeasure = String(args.unit);
      if (args.category !== undefined) updates.productCategory = String(args.category);
      if (args.shelf_life_days !== undefined) {
        updates.shelfLifeDays = Number(args.shelf_life_days);
      }
      if (args.expiry_date !== undefined) {
        updates.expiryDateProduct = args.expiry_date
          ? Timestamp.fromDate(parseIsoDateSafe(args.expiry_date))
          : null;
      }
      if (args.quantity !== undefined) {
        const qty = Number(args.quantity);
        if (!Number.isFinite(qty) || qty < 0) {
          throw new Error("Quantità non valida.");
        }
        if (qty <= 0) {
          Object.assign(updates, buildZeroQuantityResetPatch());
        } else {
          updates.productQuantity = qty;
        }
      }

      await ref.update(updates);
      return { text: `Prodotto ${ref.id} aggiornato con successo.` };
    }

    case "pantry_open_item": {
      const { ref, data } = await assertProductAccess(getId(), user);
      const shelfLifeDays =
        typeof args.shelf_life_days === "number" && args.shelf_life_days > 0
          ? args.shelf_life_days
          : data.shelfLifeDays && data.shelfLifeDays > 0
          ? data.shelfLifeDays
          : 3;
      const openedAt = new Date();
      const openedExpiryAt = new Date(openedAt.getTime() + shelfLifeDays * 86_400_000);

      await ref.update({
        isOpened: true,
        productOpenedAt: Timestamp.fromDate(openedAt),
        productOpenedExpiryAt: Timestamp.fromDate(openedExpiryAt),
        shelfLifeDays,
        productUpdatedAt: FieldValue.serverTimestamp(),
      });

      return {
        text: `Alimento '${data.productName}' aperto! Nuova scadenza post-apertura: ${formatAdminTimestamp(openedExpiryAt)} (${shelfLifeDays} giorni).`,
      };
    }

    case "pantry_freeze_item": {
      const { ref, data } = await assertProductAccess(getId(), user);
      const months = typeof args.months === "number" && args.months > 0 ? Math.floor(args.months) : 3;
      const now = new Date();
      const frozenExpiry = args.custom_expiry_date
        ? parseIsoDateSafe(args.custom_expiry_date)
        : addMonthsClamped(now, months);

      await ref.update({
        isFrozen: true,
        productFrozenAt: Timestamp.fromDate(now),
        productFrozenExpiryAt: Timestamp.fromDate(frozenExpiry),
        frozenMonthsDuration: months,
        originalExpiryDateBeforeFreeze:
          data.originalExpiryDateBeforeFreeze || data.expiryDateProduct || null,
        productUpdatedAt: FieldValue.serverTimestamp(),
      });

      return {
        text: `Alimento '${data.productName}' congelato! Nuova scadenza nel freezer: ${formatAdminTimestamp(frozenExpiry)}.`,
      };
    }

    case "pantry_unfreeze_item": {
      const { ref, data } = await assertProductAccess(getId(), user);
      const mode = args.mode === "restore_original" ? "restore_original" : "consume_soon";
      const now = new Date();

      if (mode === "consume_soon") {
        const hours =
          typeof args.hours_to_consume === "number" && args.hours_to_consume > 0
            ? args.hours_to_consume
            : 48;
        const openedExpiry = new Date(now.getTime() + hours * 3_600_000);
        const existingPkgExp = data.expiryDateProduct?.toDate?.();
        const shouldClearPastPkg =
          existingPkgExp instanceof Date && existingPkgExp.getTime() < openedExpiry.getTime();

        await ref.update({
          isFrozen: false,
          isOpened: true,
          productOpenedAt: Timestamp.fromDate(now),
          productOpenedExpiryAt: Timestamp.fromDate(openedExpiry),
          shelfLifeDays: Math.ceil(hours / 24),
          productFrozenAt: null,
          productFrozenExpiryAt: null,
          originalExpiryDateBeforeFreeze: null,
          ...(shouldClearPastPkg ? { expiryDateProduct: null } : {}),
          productUpdatedAt: FieldValue.serverTimestamp(),
        });

        return {
          text: `Alimento '${data.productName}' scongelato (consumo rapido entro ${formatAdminTimestamp(openedExpiry)}).`,
        };
      }

      const originalDate = data.originalExpiryDateBeforeFreeze || data.expiryDateProduct || null;
      await ref.update({
        isFrozen: false,
        expiryDateProduct: originalDate,
        productFrozenAt: null,
        productFrozenExpiryAt: null,
        originalExpiryDateBeforeFreeze: null,
        productUpdatedAt: FieldValue.serverTimestamp(),
      });

      return {
        text: `Alimento '${data.productName}' scongelato! Scadenza originale ripristinata (${formatAdminTimestamp(originalDate) || "nessuna"}).`,
      };
    }

    case "pantry_consume_item": {
      const productId = getId();
      const { ref } = await assertProductAccess(productId, user);

      const outcome = await adminDb.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) throw new Error("Prodotto non trovato.");
        const pData = snap.data() || {};
        const currentQty = Number(pData.productQuantity ?? 0);
        if (currentQty <= 0) {
          throw new Error("Il prodotto ha già quantità 0.");
        }

        const requestedQty = args.quantity !== undefined ? Number(args.quantity) : currentQty;
        if (!Number.isFinite(requestedQty) || requestedQty <= 0) {
          throw new Error("La quantità da consumare deve essere > 0.");
        }
        const consumedQty = Math.min(currentQty, requestedQty);
        const remaining = Math.max(0, currentQty - consumedQty);

        const requestedRes =
          args.resolution === "wasted" ||
          args.resolution === "rescued" ||
          args.resolution === "consumed"
            ? args.resolution
            : "auto";
        const resolution = classifyConsumptionResolution(pData, requestedRes);

        if (remaining <= 0) {
          tx.update(ref, {
            ...buildZeroQuantityResetPatch(),
            productUpdatedAt: FieldValue.serverTimestamp(),
          });
        } else {
          tx.update(ref, {
            productQuantity: remaining,
            productUpdatedAt: FieldValue.serverTimestamp(),
          });
        }

        const historyRef = adminDb
          .collection("pantries")
          .doc(pData.productPantryId)
          .collection("history")
          .doc();
        tx.set(historyRef, {
          logId: historyRef.id,
          productId,
          productName: pData.productName,
          productCategory: pData.productCategory || "Altro",
          carbonFootprint: pData.carbonFootprint ?? null,
          quantityHistory: consumedQty,
          pantryId: pData.productPantryId,
          resolvedAt: FieldValue.serverTimestamp(),
          resolution,
        });

        return {
          name: pData.productName,
          unit: pData.productUnitOfMeasure || "pz",
          consumedQty,
          remaining,
          resolution,
        };
      });

      return {
        text:
          outcome.remaining <= 0
            ? `Prodotto '${outcome.name}' terminato (${outcome.consumedQty} ${outcome.unit}, esito: '${outcome.resolution}'). Giacenza portata a 0 con reset scadenze.`
            : `Consumati ${outcome.consumedQty} ${outcome.unit} di '${outcome.name}' (esito: '${outcome.resolution}'). Giacenza rimanente: ${outcome.remaining}.`,
      };
    }

    case "pantry_delete_item": {
      const { ref, data } = await assertProductAccess(getId(), user);
      const shoppingSnap = await adminDb
        .collection("shoppingListItems")
        .where("listItemPantryId", "==", data.productPantryId)
        .where("listItemProductId", "==", ref.id)
        .get();

      const ops: Array<(batch: FirebaseFirestore.WriteBatch) => void> = [];
      shoppingSnap.forEach((docSnap) => {
        ops.push((batch) =>
          batch.update(docSnap.ref, {
            listItemProductId: null,
            listItemUpdatedAt: FieldValue.serverTimestamp(),
          })
        );
      });
      ops.push((batch) => batch.delete(ref));
      await commitAdminBatchOps(ops);

      return { text: `Prodotto ${ref.id} rimosso dall'inventario.` };
    }

    default:
      return null;
  }
}
