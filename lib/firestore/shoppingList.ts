import { db } from "../firebase";
import {
  collection,
  doc,
  writeBatch,
  serverTimestamp,
  Timestamp,
  query,
  where,
  getDocs,
  getDoc,
  updateDoc,
} from "firebase/firestore";
import type { ShoppingListItem } from "../../types/firestore/shoppingListItemType";
import type { Product } from "../../types/firestore/productType";
import { getProductsByPantry } from "./products";
import { findPantryMatch } from "@/lib/domain/ingredientMatcher";
import { getFoodIcon } from "@/lib/domain/foodIcons";

const BATCH_CHUNK_SIZE = 450;

function dispatchShoppingListEvents(includeInventory = false) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("shopping-list-updated"));
    if (includeInventory) {
      window.dispatchEvent(new CustomEvent("inventory-updated"));
    }
  }
}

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

export async function addProductToShoppingList(product: Product): Promise<string> {
  if (!product.productId) {
    throw new Error("Il prodotto deve avere un ID per essere aggiunto alla lista della spesa.");
  }
  if (!product.productPantryId) {
    throw new Error("Il prodotto deve appartenere a una dispensa valida.");
  }

  let existingItemId: string | null = null;
  const duplicateItemIds: string[] = [];

  try {
    const q = query(
      collection(db, "shoppingListItems"),
      where("listItemPantryId", "==", product.productPantryId),
      where("listItemProductId", "==", product.productId)
    );
    const snapshot = await getDocs(q);
    snapshot.forEach((itemDoc) => {
      if (!existingItemId) {
        existingItemId = itemDoc.id;
      } else {
        duplicateItemIds.push(itemDoc.id);
      }
    });
  } catch (error) {
    console.warn("Impossibile verificare elementi duplicati nella lista della spesa:", error);
  }

  const batch = writeBatch(db);
  let targetItemId: string;

  if (existingItemId) {
    targetItemId = existingItemId;
    batch.update(doc(db, "shoppingListItems", existingItemId), {
      listItemName: product.productName,
      listItemPantryId: product.productPantryId,
      listItemStatus: "toBuy",
      listItemReservedBy: null,
      listItemReservedAt: null,
      listItemPurchasedBy: null,
      listItemPurchasedAt: null,
      listItemUpdatedAt: serverTimestamp(),
    });

    for (const dupId of duplicateItemIds) {
      batch.delete(doc(db, "shoppingListItems", dupId));
    }
  } else {
    const shoppingListRef = doc(collection(db, "shoppingListItems"));
    targetItemId = shoppingListRef.id;

    const newListItem: ShoppingListItem = {
      listItemId: shoppingListRef.id,
      listItemPantryId: product.productPantryId,
      listItemName: product.productName,
      listItemProductId: product.productId,
      listItemStatus: "toBuy",
      listItemCreatedAt: serverTimestamp() as Timestamp,
    };

    batch.set(shoppingListRef, newListItem);
  }

  batch.update(doc(db, "products", product.productId), {
    addToShoppingList: true,
    productShoppingListItemId: targetItemId,
    productUpdatedAt: serverTimestamp(),
  });

  await batch.commit();
  dispatchShoppingListEvents(true);

  return targetItemId;
}

export async function removeProductFromShoppingList(product: Product): Promise<void> {
  if (!product.productId) {
    throw new Error("Il prodotto deve avere un ID.");
  }

  const batch = writeBatch(db);
  const deletedItemIds = new Set<string>();

  if (product.productShoppingListItemId) {
    deletedItemIds.add(product.productShoppingListItemId);
    batch.delete(doc(db, "shoppingListItems", product.productShoppingListItemId));
  }

  if (product.productPantryId) {
    try {
      const q = query(
        collection(db, "shoppingListItems"),
        where("listItemPantryId", "==", product.productPantryId),
        where("listItemProductId", "==", product.productId)
      );
      const snapshot = await getDocs(q);
      snapshot.forEach((itemDoc) => {
        if (!deletedItemIds.has(itemDoc.id)) {
          deletedItemIds.add(itemDoc.id);
          batch.delete(itemDoc.ref);
        }
      });
    } catch (error) {
      console.warn("Impossibile recuperare elementi orfani della lista della spesa:", error);
    }
  }

  batch.update(doc(db, "products", product.productId), {
    addToShoppingList: false,
    productShoppingListItemId: null,
    productUpdatedAt: serverTimestamp(),
  });

  await batch.commit();
  dispatchShoppingListEvents(true);
}

export async function deleteShoppingListItem(
  listItemId: string,
  productId?: string | null,
  pantryId?: string | null
): Promise<void> {
  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
  ops.push((batch) => batch.delete(doc(db, "shoppingListItems", listItemId)));

  let targetProductId = productId;
  let targetPantryId = pantryId;
  let didUpdateInventory = false;

  if (!targetProductId || !targetPantryId) {
    try {
      const itemSnap = await getDoc(doc(db, "shoppingListItems", listItemId));
      if (itemSnap.exists()) {
        const itemData = itemSnap.data();
        if (!targetProductId) targetProductId = itemData?.listItemProductId;
        if (!targetPantryId) targetPantryId = itemData?.listItemPantryId;
      }
    } catch (e) {
      console.warn("Impossibile recuperare dettagli elemento lista spesa:", e);
    }
  }

  if (targetProductId) {
    const productRef = doc(db, "products", targetProductId);
    const prodSnap = await getDoc(productRef);
    if (prodSnap.exists()) {
      ops.push((batch) =>
        batch.update(productRef, {
          addToShoppingList: false,
          productShoppingListItemId: null,
          productUpdatedAt: serverTimestamp(),
        })
      );
      didUpdateInventory = true;
    }
  }

  if (targetPantryId) {
    try {
      const q = query(
        collection(db, "products"),
        where("productPantryId", "==", targetPantryId),
        where("productShoppingListItemId", "==", listItemId)
      );
      const snap = await getDocs(q);
      snap.forEach((pDoc) => {
        if (pDoc.id !== targetProductId) {
          ops.push((batch) =>
            batch.update(pDoc.ref, {
              addToShoppingList: false,
              productShoppingListItemId: null,
              productUpdatedAt: serverTimestamp(),
            })
          );
          didUpdateInventory = true;
        }
      });
    } catch (err) {
      console.warn("Controllo prodotti referenziati con targetPantryId:", err);
    }
  }

  await commitOpsInChunks(ops);
  dispatchShoppingListEvents(didUpdateInventory);
}

export async function getShoppingListItemsByPantry(pantryId: string): Promise<ShoppingListItem[]> {
  const q = query(
    collection(db, "shoppingListItems"),
    where("listItemPantryId", "==", pantryId)
  );

  const querySnapshot = await getDocs(q);
  const items: ShoppingListItem[] = [];

  querySnapshot.forEach((docSnap) => {
    items.push({ listItemId: docSnap.id, ...docSnap.data() } as ShoppingListItem);
  });

  return items;
}

export async function updateShoppingListItemStatus(
  listItemId: string,
  newStatus: ShoppingListItem["listItemStatus"],
  memberName?: string
): Promise<void> {
  const itemRef = doc(db, "shoppingListItems", listItemId);
  const updateData: Record<string, unknown> = {
    listItemStatus: newStatus,
    listItemUpdatedAt: serverTimestamp(),
  };

  if (newStatus === "reserved") {
    updateData.listItemReservedBy = memberName || "Membro";
    updateData.listItemReservedAt = serverTimestamp();
    updateData.listItemPurchasedBy = null;
    updateData.listItemPurchasedAt = null;
  } else if (newStatus === "purchased") {
    updateData.listItemPurchasedBy = memberName || "Membro";
    updateData.listItemPurchasedAt = serverTimestamp();
  } else {
    updateData.listItemReservedBy = null;
    updateData.listItemReservedAt = null;
    updateData.listItemPurchasedBy = null;
    updateData.listItemPurchasedAt = null;
  }

  await updateDoc(itemRef, updateData);
  dispatchShoppingListEvents(false);
}

export async function updateShoppingListItemNote(
  listItemId: string,
  note: string | null
): Promise<void> {
  const itemRef = doc(db, "shoppingListItems", listItemId);
  const cleanNote = note ? note.trim() : "";
  await updateDoc(itemRef, {
    listItemNote: cleanNote || null,
    listItemUpdatedAt: serverTimestamp(),
  });
  dispatchShoppingListEvents(false);
}

function guessFoodCategory(itemName: string): string {
  const name = itemName.toLowerCase();

  if (/latte|yogurt|panna|burro|formaggio|parmigiano|mozzarella|ricotta|stracchino|gorgonzola|caciotta|uov[ao]/i.test(name)) return "Latticini";
  if (/carne|manzo|pollo|maiale|tacchino|vitello|salsiccia|prosciutto|salame|bacon|pancetta|bistecca|hamburger|macinato/i.test(name)) return "Carne";
  if (/pesce|tonno|salmone|merluzzo|orata|spigola|gamber[io]|calamar[io]|polp[io]|alici|sarde|cozze|vongole/i.test(name)) return "Pesce";
  if (/mela|mele|pera|pere|banana|banane|arancia|arance|limon[ei]|fragol[ae]|uva|pesc[ae]|albicocc[ae]|ciliegie|kiwi|ananas|mango|avocado/i.test(name)) return "Frutta";
  if (/insalata|pomodor[io]|zucchin[ae]|carot[ae]|patat[ae]|cipoll[ae]|peperon[ei]|melanzan[ae]|spinac[io]|fungh[io]|pisell[io]|fagiol[io]|broccoli/i.test(name)) return "Verdura";
  if (/acqua|succo|vino|birra|cola|aranciata|tè|the|caffè|tisana|bevanda/i.test(name)) return "Bevande";
  if (/pasta|spaghetti|penne|rigatoni|fusilli|riso|farina|pane|gnocchi/i.test(name)) return "Pasta";
  if (/biscott[io]|cioccolat[ao]|torta|dolc[ei]|crostat[ae]|marmellata|miele|nutella|brioche/i.test(name)) return "Dolci";
  if (/patatine|cracker|taralli|snack|popcorn|arachidi/i.test(name)) return "Snack";

  return "Altro";
}

export async function addRawItemToShoppingList(
  pantryId: string,
  itemName: string,
  options?: {
    category?: string;
    unit?: string;
    existingProducts?: Product[];
  }
): Promise<string> {
  const cleanName = itemName.trim();
  if (!cleanName) {
    throw new Error("Il nome dell'alimento non può essere vuoto.");
  }

  let existingProducts: Product[] = options?.existingProducts ?? [];
  if (!options?.existingProducts) {
    try {
      existingProducts = await getProductsByPantry(pantryId);
    } catch (err) {
      console.warn("Impossibile recuperare i prodotti per il matching:", err);
    }
  }

  const match = findPantryMatch(cleanName, existingProducts);
  if (match.matched && match.matchedProduct && match.matchedProduct.productId) {
    return await addProductToShoppingList(match.matchedProduct);
  }

  const category = options?.category || guessFoodCategory(cleanName);
  const unit = options?.unit || "pz";
  const icon = getFoodIcon(cleanName, category);

  const batch = writeBatch(db);
  const productRef = doc(collection(db, "products"));
  const shoppingListRef = doc(collection(db, "shoppingListItems"));

  const newProduct: Product = {
    productId: productRef.id,
    productName: cleanName,
    productQuantity: 0,
    productUnitOfMeasure: unit,
    productCategory: category,
    productIcon: icon,
    addToShoppingList: true,
    productShoppingListItemId: shoppingListRef.id,
    productPantryId: pantryId,
    productCreatedAt: serverTimestamp() as Timestamp,
    productUpdatedAt: serverTimestamp() as Timestamp,
  };

  const newListItem: ShoppingListItem = {
    listItemId: shoppingListRef.id,
    listItemPantryId: pantryId,
    listItemName: cleanName,
    listItemProductId: productRef.id,
    listItemStatus: "toBuy",
    listItemCreatedAt: serverTimestamp() as Timestamp,
  };

  batch.set(productRef, newProduct);
  batch.set(shoppingListRef, newListItem);

  await batch.commit();
  dispatchShoppingListEvents(true);

  return shoppingListRef.id;
}

/**
 * Aggiunge in batch più articoli alla lista della spesa evitando N+1 query Firestore.
 */
export async function addRawItemsBatchToShoppingList(
  pantryId: string,
  items: Array<{ name: string; category?: string; unit?: string }>,
  existingProductsOverride?: Product[]
): Promise<string[]> {
  const cleanItems = items
    .map((it) => ({ ...it, name: it.name.trim() }))
    .filter((it) => it.name.length > 0);
  if (cleanItems.length === 0) return [];

  const [existingProducts, existingShoppingItems] = await Promise.all([
    existingProductsOverride
      ? Promise.resolve(existingProductsOverride)
      : getProductsByPantry(pantryId),
    getShoppingListItemsByPantry(pantryId),
  ]);

  const shoppingByProductId = new Map<string, ShoppingListItem>();
  for (const sItem of existingShoppingItems) {
    if (sItem.listItemProductId && !shoppingByProductId.has(sItem.listItemProductId)) {
      shoppingByProductId.set(sItem.listItemProductId, sItem);
    }
  }

  const mutableProducts: Product[] = [...existingProducts];
  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
  const createdIds: string[] = [];

  for (const it of cleanItems) {
    const match = findPantryMatch(it.name, mutableProducts);
    if (match.matched && match.matchedProduct?.productId) {
      const prod = match.matchedProduct;
      const existingListItem = shoppingByProductId.get(prod.productId!);

      if (existingListItem) {
        createdIds.push(existingListItem.listItemId);
        ops.push((batch) => {
          batch.update(doc(db, "shoppingListItems", existingListItem.listItemId), {
            listItemName: prod.productName,
            listItemStatus: "toBuy",
            listItemReservedBy: null,
            listItemReservedAt: null,
            listItemPurchasedBy: null,
            listItemPurchasedAt: null,
            listItemUpdatedAt: serverTimestamp(),
          });
          batch.update(doc(db, "products", prod.productId!), {
            addToShoppingList: true,
            productShoppingListItemId: existingListItem.listItemId,
            productUpdatedAt: serverTimestamp(),
          });
        });
      } else {
        const listRef = doc(collection(db, "shoppingListItems"));
        createdIds.push(listRef.id);
        const newListItem: ShoppingListItem = {
          listItemId: listRef.id,
          listItemPantryId: pantryId,
          listItemName: prod.productName,
          listItemProductId: prod.productId,
          listItemStatus: "toBuy",
          listItemCreatedAt: serverTimestamp() as Timestamp,
        };
        shoppingByProductId.set(prod.productId!, newListItem);
        ops.push((batch) => {
          batch.set(listRef, newListItem);
          batch.update(doc(db, "products", prod.productId!), {
            addToShoppingList: true,
            productShoppingListItemId: listRef.id,
            productUpdatedAt: serverTimestamp(),
          });
        });
      }
      continue;
    }

    const category = it.category || guessFoodCategory(it.name);
    const unit = it.unit || "pz";
    const icon = getFoodIcon(it.name, category);
    const productRef = doc(collection(db, "products"));
    const listRef = doc(collection(db, "shoppingListItems"));
    createdIds.push(listRef.id);

    const newProduct: Product = {
      productId: productRef.id,
      productName: it.name,
      productQuantity: 0,
      productUnitOfMeasure: unit,
      productCategory: category,
      productIcon: icon,
      addToShoppingList: true,
      productShoppingListItemId: listRef.id,
      productPantryId: pantryId,
      productCreatedAt: serverTimestamp() as Timestamp,
      productUpdatedAt: serverTimestamp() as Timestamp,
    };

    const newListItem: ShoppingListItem = {
      listItemId: listRef.id,
      listItemPantryId: pantryId,
      listItemName: it.name,
      listItemProductId: productRef.id,
      listItemStatus: "toBuy",
      listItemCreatedAt: serverTimestamp() as Timestamp,
    };

    mutableProducts.push(newProduct);
    shoppingByProductId.set(productRef.id, newListItem);

    ops.push((batch) => {
      batch.set(productRef, newProduct);
      batch.set(listRef, newListItem);
    });
  }

  await commitOpsInChunks(ops);
  dispatchShoppingListEvents(true);
  return createdIds;
}

async function deleteShoppingQueryDocsWithProductCheck(
  docs: Array<{ id: string; ref: any; data: () => ShoppingListItem }>
): Promise<number> {
  if (docs.length === 0) return 0;

  const productIds = Array.from(
    new Set(docs.map((d) => d.data().listItemProductId).filter((id): id is string => Boolean(id)))
  );
  const existingProductIds = new Set<string>();
  const productSnaps = await Promise.all(productIds.map((pid) => getDoc(doc(db, "products", pid))));
  productSnaps.forEach((s) => {
    if (s.exists()) existingProductIds.add(s.id);
  });

  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
  for (const itemDoc of docs) {
    const data = itemDoc.data();
    ops.push((batch) => batch.delete(itemDoc.ref));
    if (data.listItemProductId && existingProductIds.has(data.listItemProductId)) {
      ops.push((batch) =>
        batch.update(doc(db, "products", data.listItemProductId!), {
          addToShoppingList: false,
          productShoppingListItemId: null,
          productUpdatedAt: serverTimestamp(),
        })
      );
    }
  }

  await commitOpsInChunks(ops);
  dispatchShoppingListEvents(true);
  return docs.length;
}

export async function deleteCompletedShoppingListItems(pantryId: string): Promise<number> {
  if (!pantryId) return 0;
  try {
    const q = query(
      collection(db, "shoppingListItems"),
      where("listItemPantryId", "==", pantryId),
      where("listItemStatus", "==", "purchased")
    );
    const snap = await getDocs(q);
    return await deleteShoppingQueryDocsWithProductCheck(
      snap.docs.map((d) => ({ id: d.id, ref: d.ref, data: () => d.data() as ShoppingListItem }))
    );
  } catch (err) {
    console.error("Errore eliminazione elementi acquistati:", err);
    throw err;
  }
}

export async function clearAllShoppingListItems(pantryId: string): Promise<number> {
  if (!pantryId) return 0;
  try {
    const q = query(
      collection(db, "shoppingListItems"),
      where("listItemPantryId", "==", pantryId)
    );
    const snap = await getDocs(q);
    return await deleteShoppingQueryDocsWithProductCheck(
      snap.docs.map((d) => ({ id: d.id, ref: d.ref, data: () => d.data() as ShoppingListItem }))
    );
  } catch (err) {
    console.error("Errore svuotamento totale lista della spesa:", err);
    throw err;
  }
}
