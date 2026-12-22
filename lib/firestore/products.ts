import { db } from "../firebase";
import {
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  query,
  where,
  updateDoc,
  writeBatch,
  runTransaction,
  serverTimestamp,
  Timestamp,
} from "firebase/firestore";
import type { Product } from "../../types/firestore/productType";
import type { ProductHistoryLog } from "../../types/firestore/productHistoryType";
import { withClientPerformanceTracking } from "@/lib/performance-logger.client";
import { addMonthsClamped, diffCalendarDays } from "@/lib/domain/dates";
import {
  buildZeroQuantityResetPatch,
  classifyConsumptionResolution,
  getEffectiveExpiryDate,
} from "@/lib/domain/expiry";
import { getFoodIcon } from "@/lib/domain/foodIcons";

const BATCH_CHUNK_SIZE = 450;

async function commitOpsInChunks(
  ops: Array<(batch: ReturnType<typeof writeBatch>) => void>
): Promise<void> {
  for (let i = 0; i < ops.length; i += BATCH_CHUNK_SIZE) {
    const batch = writeBatch(db);
    for (const op of ops.slice(i, i + BATCH_CHUNK_SIZE)) {
      op(batch);
    }
    await batch.commit();
  }
}

/**
 * Recupera i prodotti associati a una specifica dispensa (read-only: nessuna scrittura in GET).
 */
export async function getProductsByPantry(pantryId: string): Promise<Product[]> {
  return withClientPerformanceTracking(
    "db-latency",
    "getProductsByPantry",
    async () => {
      const productsRef = collection(db, "products");
      const q = query(productsRef, where("productPantryId", "==", pantryId));

      const querySnapshot = await getDocs(q);
      const products: Product[] = [];

      querySnapshot.forEach((docSnap) => {
        const data = docSnap.data() as Product;
        products.push({
          ...data,
          productId: docSnap.id,
        });
      });

      return products;
    },
    (res) => res.length
  );
}

/**
 * Aggiunge un nuovo prodotto al database.
 */
export async function addProduct(
  productData: Omit<Product, "productId" | "productCreatedAt" | "productUpdatedAt">
): Promise<string> {
  return withClientPerformanceTracking("db-latency", "addProduct", async () => {
    const productRef = doc(collection(db, "products"));
    const isZeroQuantity = (productData.productQuantity ?? 0) <= 0;

    const newProduct: Record<string, unknown> = {
      ...productData,
      ...(isZeroQuantity
        ? buildZeroQuantityResetPatch()
        : {
            productQuantity: productData.productQuantity,
            expiryDateProduct: productData.expiryDateProduct || null,
            productOpenedExpiryAt: productData.productOpenedExpiryAt || null,
            productFrozenExpiryAt: productData.productFrozenExpiryAt || null,
          }),
      productId: productRef.id,
      productCreatedAt: serverTimestamp() as Timestamp,
    };

    await setDoc(productRef, newProduct);
    return productRef.id;
  });
}

/**
 * Aggiorna i dati di un prodotto esistente applicando il reset canonico quando productQuantity <= 0.
 */
export async function updateProduct(
  productId: string,
  productData: Partial<Omit<Product, "productId" | "productCreatedAt">>
): Promise<void> {
  return withClientPerformanceTracking("db-latency", "updateProduct", async () => {
    const productRef = doc(db, "products", productId);

    const updatedData: Record<string, unknown> = {
      ...productData,
      productUpdatedAt: serverTimestamp(),
    };

    if (productData.productQuantity !== undefined && productData.productQuantity <= 0) {
      Object.assign(updatedData, buildZeroQuantityResetPatch());
    }

    await updateDoc(productRef, updatedData);
  });
}

/**
 * Elimina un prodotto e scollega in writeBatch eventuali voci correlate nella lista della spesa.
 */
export async function deleteProduct(productId: string, pantryId?: string): Promise<void> {
  return withClientPerformanceTracking("db-latency", "deleteProduct", async () => {
    const productRef = doc(db, "products", productId);
    let targetPantryId = pantryId;

    if (!targetPantryId) {
      const snap = await getDoc(productRef);
      if (!snap.exists()) return;
      targetPantryId = (snap.data() as Product).productPantryId;
    }

    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

    if (targetPantryId) {
      const q = query(
        collection(db, "shoppingListItems"),
        where("listItemPantryId", "==", targetPantryId),
        where("listItemProductId", "==", productId)
      );
      const shoppingSnap = await getDocs(q);
      shoppingSnap.forEach((itemDoc) => {
        ops.push((batch) => {
          batch.update(itemDoc.ref, {
            listItemProductId: null,
            listItemUpdatedAt: serverTimestamp(),
          });
        });
      });
    }

    ops.push((batch) => {
      batch.delete(productRef);
    });

    await commitOpsInChunks(ops);
  });
}

/**
 * Recupera i prodotti in scadenza entro N giorni usando getEffectiveExpiryDate e diffCalendarDays.
 * Accetta `preloadedProducts` per evitare query duplicate quando l'inventario è già caricato.
 */
export async function getExpiringProductsByPantry(
  pantryId: string,
  daysUntilExpiry: number = 7,
  preloadedProducts?: Product[]
): Promise<Product[]> {
  return withClientPerformanceTracking(
    "db-latency",
    "getExpiringProductsByPantry",
    async () => {
      const allProducts = preloadedProducts ?? (await getProductsByPantry(pantryId));
      const now = new Date();

      const expiring = allProducts
        .map((product) => ({
          product,
          effectiveDate: getEffectiveExpiryDate(product),
        }))
        .filter(({ effectiveDate }) => {
          if (!effectiveDate) return false;
          return diffCalendarDays(effectiveDate, now) <= daysUntilExpiry;
        })
        .sort((a, b) => a.effectiveDate!.getTime() - b.effectiveDate!.getTime())
        .map(({ product }) => product);

      return expiring;
    },
    (res) => res.length
  );
}

/**
 * Congela un alimento in transazione atomica usando addMonthsClamped.
 */
export async function freezeProduct(
  productId: string,
  monthsDuration: number = 3,
  customExpiryDate?: Date
): Promise<void> {
  return withClientPerformanceTracking("db-latency", "freezeProduct", async () => {
    const productRef = doc(db, "products", productId);
    const safeMonths =
      Number.isFinite(monthsDuration) && monthsDuration > 0 ? Math.floor(monthsDuration) : 3;

    await runTransaction(db, async (tx) => {
      const snap = await tx.get(productRef);
      if (!snap.exists()) throw new Error("Prodotto non trovato");

      const currentData = snap.data() as Product;
      const now = new Date();
      const frozenExpiry = customExpiryDate ?? addMonthsClamped(now, safeMonths);

      tx.update(productRef, {
        isFrozen: true,
        productFrozenAt: Timestamp.fromDate(now),
        productFrozenExpiryAt: Timestamp.fromDate(frozenExpiry),
        frozenMonthsDuration: safeMonths,
        originalExpiryDateBeforeFreeze:
          currentData.originalExpiryDateBeforeFreeze || currentData.expiryDateProduct || null,
        productUpdatedAt: serverTimestamp(),
      });
    });
  });
}

/**
 * Scongela un alimento in transazione atomica.
 * In modalità `consume_soon` azzera i campi freezer e rimuove eventuale `expiryDateProduct`
 * già precedente alla nuova data post-scongelamento (evita prodotti subito segnati "Scaduti").
 */
export async function unfreezeProduct(
  productId: string,
  mode: "consume_soon" | "restore_original" = "consume_soon",
  hoursToConsume: number = 48
): Promise<void> {
  return withClientPerformanceTracking("db-latency", "unfreezeProduct", async () => {
    const productRef = doc(db, "products", productId);
    const safeHours = Number.isFinite(hoursToConsume) && hoursToConsume > 0 ? hoursToConsume : 48;

    await runTransaction(db, async (tx) => {
      const snap = await tx.get(productRef);
      if (!snap.exists()) throw new Error("Prodotto non trovato");

      const currentData = snap.data() as Product;
      const now = new Date();

      if (mode === "consume_soon") {
        const openedExpiry = new Date(now.getTime() + safeHours * 60 * 60 * 1000);
        const existingPkgExp = currentData.expiryDateProduct?.toDate?.();
        const shouldClearPastPkgExp =
          existingPkgExp instanceof Date && existingPkgExp.getTime() < openedExpiry.getTime();

        tx.update(productRef, {
          isFrozen: false,
          isOpened: true,
          productOpenedAt: Timestamp.fromDate(now),
          productOpenedExpiryAt: Timestamp.fromDate(openedExpiry),
          shelfLifeDays: Math.ceil(safeHours / 24),
          productFrozenAt: null,
          productFrozenExpiryAt: null,
          originalExpiryDateBeforeFreeze: null,
          ...(shouldClearPastPkgExp ? { expiryDateProduct: null } : {}),
          productUpdatedAt: serverTimestamp(),
        });
      } else {
        const originalDate =
          currentData.originalExpiryDateBeforeFreeze || currentData.expiryDateProduct || null;
        tx.update(productRef, {
          isFrozen: false,
          expiryDateProduct: originalDate,
          productFrozenAt: null,
          productFrozenExpiryAt: null,
          originalExpiryDateBeforeFreeze: null,
          productUpdatedAt: serverTimestamp(),
        });
      }
    });
  });
}

/**
 * Segna un alimento come aperto in transazione atomica.
 */
export async function openProduct(
  productId: string,
  shelfLifeDaysOverride?: number
): Promise<void> {
  return withClientPerformanceTracking("db-latency", "openProduct", async () => {
    const productRef = doc(db, "products", productId);

    await runTransaction(db, async (tx) => {
      const snap = await tx.get(productRef);
      if (!snap.exists()) throw new Error("Prodotto non trovato");

      const currentData = snap.data() as Product;
      const now = new Date();
      const shelfLife =
        typeof shelfLifeDaysOverride === "number" && shelfLifeDaysOverride > 0
          ? shelfLifeDaysOverride
          : currentData.shelfLifeDays && currentData.shelfLifeDays > 0
          ? currentData.shelfLifeDays
          : 3;
      const openedExpiry = new Date(now.getTime() + shelfLife * 24 * 60 * 60 * 1000);

      tx.update(productRef, {
        isOpened: true,
        productOpenedAt: Timestamp.fromDate(now),
        productOpenedExpiryAt: Timestamp.fromDate(openedExpiry),
        shelfLifeDays: shelfLife,
        productUpdatedAt: serverTimestamp(),
      });
    });
  });
}

/**
 * Consuma una quantità di alimento in transazione atomica con storico integrato.
 * A quantità <= 0 porta il prodotto a qty: 0 con reset canonico (non elimina la scheda).
 */
export async function consumeProduct(
  productId: string,
  quantityToConsume: number = 1,
  resolution: "consumed" | "wasted" = "consumed"
): Promise<void> {
  if (!Number.isFinite(quantityToConsume) || quantityToConsume <= 0) {
    return;
  }

  return withClientPerformanceTracking("db-latency", "consumeProduct", async () => {
    const productRef = doc(db, "products", productId);

    await runTransaction(db, async (tx) => {
      const snap = await tx.get(productRef);
      if (!snap.exists()) throw new Error("Prodotto non trovato");

      const currentData = snap.data() as Product;
      const currentQty = currentData.productQuantity ?? 0;
      if (currentQty <= 0) return;

      const consumedQty = Math.min(currentQty, quantityToConsume);
      const remainingQty = Math.max(0, currentQty - consumedQty);

      if (remainingQty <= 0) {
        tx.update(productRef, {
          ...buildZeroQuantityResetPatch(),
          productUpdatedAt: serverTimestamp(),
        });
      } else {
        tx.update(productRef, {
          productQuantity: remainingQty,
          productUpdatedAt: serverTimestamp(),
        });
      }

      if (currentData.productPantryId) {
        const finalResolution = classifyConsumptionResolution(currentData, resolution);
        const historyRef = doc(collection(db, "pantries", currentData.productPantryId, "history"));
        const logEntry: ProductHistoryLog = {
          logId: historyRef.id,
          productId: snap.id,
          productName: currentData.productName,
          productCategory: currentData.productCategory,
          quantityHistory: consumedQty,
          pantryId: currentData.productPantryId,
          resolvedAt: serverTimestamp() as Timestamp,
          resolution: finalResolution,
          carbonFootprint: currentData.carbonFootprint ?? null,
        };
        tx.set(historyRef, logEntry);
      }
    });
  });
}

/**
 * Assegna automaticamente l'icona migliore ai prodotti sprovvisti tramite writeBatch chunkati (<=450).
 * Scrive anche il fallback "🍽️" per evitare loop infiniti di auto-assegnazione.
 */
export async function autoAssignIconsToPantryProducts(pantryId: string): Promise<number> {
  const products = await getProductsByPantry(pantryId);
  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

  for (const prod of products) {
    if (!prod.productId) continue;
    if (!prod.productIcon || prod.productIcon.trim() === "") {
      const resolvedIcon = getFoodIcon(prod.productName, prod.productCategory) || "🍽️";
      const productRef = doc(db, "products", prod.productId);
      ops.push((batch) => {
        batch.update(productRef, {
          productIcon: resolvedIcon,
          productUpdatedAt: serverTimestamp(),
        });
      });
    }
  }

  if (ops.length > 0) {
    await commitOpsInChunks(ops);
  }

  return ops.length;
}
