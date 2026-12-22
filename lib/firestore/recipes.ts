import { db } from "../firebase";
import {
  collection,
  doc,
  getDocs,
  getDoc,
  writeBatch,
  query,
  orderBy,
  serverTimestamp,
  Timestamp,
  FieldValue,
} from "firebase/firestore";
import type { Recipe } from "@/types/firestore/recipeType";
import { withClientPerformanceTracking } from "@/lib/performance-logger.client";

/**
 * Rimuove ricorsivamente le proprietà `undefined` preservando intatti
 * FieldValue (serverTimestamp/increment/arrayUnion/arrayRemove), Timestamp e Date.
 */
function removeUndefinedFields<T>(obj: T): T {
  if (obj === null || typeof obj !== "object") {
    return obj;
  }
  if (
    obj instanceof Date ||
    obj instanceof Timestamp ||
    obj instanceof FieldValue ||
    ("isEqual" in obj && typeof (obj as { isEqual?: unknown }).isEqual === "function") ||
    "_methodName" in obj
  ) {
    return obj;
  }
  if (Array.isArray(obj)) {
    return obj.map((item) => removeUndefinedFields(item)) as unknown as T;
  }
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      clean[key] = removeUndefinedFields(value);
    }
  }
  return clean as T;
}

/**
 * Salva o aggiorna una ricetta preservando recipeCreatedAt sugli update
 * e scrivendo atomicamente profilo personale + condivisione dispensa.
 */
export async function saveRecipe(
  userId: string,
  recipeData: Omit<Recipe, "recipeId" | "recipeAuthorUid" | "recipeCreatedAt" | "recipeUpdatedAt"> & {
    recipeId?: string;
    recipeAuthorUid?: string;
  },
  pantryId?: string | null
): Promise<string> {
  return withClientPerformanceTracking("db-latency", "saveRecipe", async () => {
    const userRecipesCol = collection(db, "users", userId, "recipes");
    const docRef = recipeData.recipeId
      ? doc(userRecipesCol, recipeData.recipeId)
      : doc(userRecipesCol);

    const docId = docRef.id;
    let existingCreatedAt: Timestamp | FieldValue = serverTimestamp();

    if (recipeData.recipeId) {
      const existingSnap = await getDoc(docRef);
      if (existingSnap.exists()) {
        const existingData = existingSnap.data();
        if (existingData?.recipeCreatedAt) {
          existingCreatedAt = existingData.recipeCreatedAt as Timestamp;
        }
      }
    }

    const rawData = {
      ...recipeData,
      recipeId: docId,
      recipeAuthorUid: userId,
      recipeSharedWithPantryId: pantryId || null,
      recipeCreatedAt: existingCreatedAt,
      recipeUpdatedAt: serverTimestamp(),
    };

    const dataToSave = removeUndefinedFields(rawData);
    const batch = writeBatch(db);
    batch.set(docRef, dataToSave);

    if (pantryId) {
      const sharedRef = doc(db, "pantries", pantryId, "sharedRecipes", docId);
      batch.set(sharedRef, dataToSave);
    }

    await batch.commit();
    return docId;
  });
}

export async function getUserRecipes(userId: string): Promise<Recipe[]> {
  return withClientPerformanceTracking("db-latency", "getUserRecipes", async () => {
    const colRef = collection(db, "users", userId, "recipes");
    const q = query(colRef, orderBy("recipeCreatedAt", "desc"));
    const snap = await getDocs(q);

    return snap.docs.map((d) => ({
      ...d.data(),
      recipeId: d.id,
    })) as Recipe[];
  });
}

export async function getPantrySharedRecipes(pantryId: string): Promise<Recipe[]> {
  return withClientPerformanceTracking("db-latency", "getPantrySharedRecipes", async () => {
    const colRef = collection(db, "pantries", pantryId, "sharedRecipes");
    const q = query(colRef, orderBy("recipeCreatedAt", "desc"));
    const snap = await getDocs(q);

    return snap.docs.map((d) => ({
      ...d.data(),
      recipeId: d.id,
    })) as Recipe[];
  });
}

export async function deleteRecipe(
  userId: string,
  recipeId: string,
  pantryId?: string | null
): Promise<void> {
  return withClientPerformanceTracking("db-latency", "deleteRecipe", async () => {
    const batch = writeBatch(db);
    batch.delete(doc(db, "users", userId, "recipes", recipeId));

    if (pantryId) {
      batch.delete(doc(db, "pantries", pantryId, "sharedRecipes", recipeId));
    }

    await batch.commit();
  });
}

export async function toggleShareRecipe(
  userId: string,
  recipe: Recipe,
  pantryId: string,
  shouldShare: boolean
): Promise<void> {
  if (!recipe.recipeId) return;

  return withClientPerformanceTracking("db-latency", "toggleShareRecipe", async () => {
    const userDocRef = doc(db, "users", userId, "recipes", recipe.recipeId!);
    const sharedRef = doc(db, "pantries", pantryId, "sharedRecipes", recipe.recipeId!);
    const batch = writeBatch(db);

    if (shouldShare) {
      const sanitized = removeUndefinedFields({
        ...recipe,
        recipeAuthorUid: recipe.recipeAuthorUid || userId,
        recipeSharedWithPantryId: pantryId,
        recipeUpdatedAt: serverTimestamp(),
      });
      batch.update(userDocRef, {
        recipeSharedWithPantryId: pantryId,
        recipeUpdatedAt: serverTimestamp(),
      });
      batch.set(sharedRef, sanitized);
    } else {
      batch.update(userDocRef, {
        recipeSharedWithPantryId: null,
        recipeUpdatedAt: serverTimestamp(),
      });
      batch.delete(sharedRef);
    }

    await batch.commit();
  });
}
