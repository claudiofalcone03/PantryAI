"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useMemo,
  useRef,
} from "react";
import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import type { UserProfile } from "@/types/firestore/userProfileType";
import { DEFAULT_PANTRY_CATEGORIES, type Pantry } from "@/types/firestore/pantryType";
import type { Product } from "@/types/firestore/productType";
import type { ShoppingListItem } from "@/types/firestore/shoppingListItemType";
import {
  ZERO_QUANTITY_RESET_FIELDS,
  hasStaleZeroQuantityState,
  sanitizeZeroQuantityProduct,
  autoAssignIconsToPantryProducts,
} from "@/lib/firestore/products";
import {
  saveCachedProducts,
  getCachedProducts,
  saveCachedShoppingItems,
  getCachedShoppingItems,
} from "@/lib/offline/indexedDb";
import {
  STORAGE_KEY_FOOD_WASTE_TELEMETRY,
  STORAGE_KEY_INVENTORY_SORT,
} from "@/lib/firestore/userProfile";

interface PantryDataContextValue {
  userId: string | null;
  userEmail: string;
  userDisplayName: string;
  userProfile: UserProfile | null;
  currentPantryId: string;
  pantry: Pantry | null;
  pantryName: string;
  pantryCategories: string[];
  pantryCategoryIcons: Record<string, string>;
  products: Product[];
  shoppingListItems: ShoppingListItem[];
  isLoadingProducts: boolean;
  isLoadingShoppingList: boolean;
  patchProductLocally: (productId: string, patch: Partial<Product>) => void;
  removeProductLocally: (productId: string) => void;
  patchShoppingItemLocally: (listItemId: string, patch: Partial<ShoppingListItem>) => void;
  removeShoppingItemLocally: (listItemId: string) => void;
  restoreShoppingItemLocally: (item: ShoppingListItem) => void;
  updatePantryCategoriesLocally: (categories: string[]) => void;
  updatePantryCategoryIconsLocally: (icons: Record<string, string>) => void;
}

const PantryDataContext = createContext<PantryDataContextValue | undefined>(undefined);

function isPermissionDeniedError(err: unknown): boolean {
  const e = err as { code?: string; message?: string } | null;
  return (
    e?.code === "permission-denied" ||
    Boolean(e?.message?.includes("Missing or insufficient permissions"))
  );
}

export function PantryDataProvider({ children }: { children: React.ReactNode }) {
  const [authState, setAuthState] = useState<{
    uid: string | null;
    email: string;
    displayName: string;
  }>(() => ({
    uid: auth.currentUser?.uid ?? null,
    email: auth.currentUser?.email ?? "",
    displayName: auth.currentUser?.displayName ?? "",
  }));

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [pantry, setPantry] = useState<Pantry | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [shoppingListItems, setShoppingListItems] = useState<ShoppingListItem[]>([]);
  const [loadedProductsForPantry, setLoadedProductsForPantry] = useState<string | null>(null);
  const [loadedShoppingForPantry, setLoadedShoppingForPantry] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  const cleanedProductIdsRef = useRef<Set<string>>(new Set());
  const iconAssignedPantriesRef = useRef<Set<string>>(new Set());
  const authRetryUidRef = useRef<string | null>(null);

  const triggerAuthTokenRetry = useCallback((err: unknown) => {
    const currentUser = auth.currentUser;
    if (!currentUser || !isPermissionDeniedError(err)) return;
    if (authRetryUidRef.current === currentUser.uid) return;
    authRetryUidRef.current = currentUser.uid;
    currentUser
      .getIdToken(true)
      .then(() => {
        setRetryNonce((n) => n + 1);
      })
      .catch(() => {
        // Lascia invariato lo stato se il refresh fallisce
      });
  }, []);

  // 1. Auth listener unico
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      if (user) {
        setAuthState({
          uid: user.uid,
          email: user.email ?? "",
          displayName: user.displayName ?? "",
        });
      } else {
        authRetryUidRef.current = null;
        setAuthState({ uid: null, email: "", displayName: "" });
        setUserProfile(null);
        setPantry(null);
        setProducts([]);
        setShoppingListItems([]);
        setLoadedProductsForPantry(null);
        setLoadedShoppingForPantry(null);
      }
    });
    return () => unsub();
  }, []);

  // 2. Listener live sul profilo utente (usa cache locale Firestore -> emissione istantanea)
  useEffect(() => {
    if (!authState.uid) return;

    const userRef = doc(db, "users", authState.uid);
    const unsub = onSnapshot(
      userRef,
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as UserProfile;
        setUserProfile(data);

        // Sincronizza preferenze leggere in localStorage per avvio istantaneo
        try {
          if (data.userProfileNavTabs?.length) {
            localStorage.setItem("user_nav_tabs", JSON.stringify(data.userProfileNavTabs));
          }
          if (data.userProfileDesktopNavTabs?.length) {
            localStorage.setItem("user_desktop_nav_tabs", JSON.stringify(data.userProfileDesktopNavTabs));
          }
          if (data.inventorySortCriteria) {
            localStorage.setItem(STORAGE_KEY_INVENTORY_SORT, data.inventorySortCriteria);
          }
          if (data.foodWasteTelemetryEnabled !== undefined && data.foodWasteTelemetryEnabled !== null) {
            localStorage.setItem(STORAGE_KEY_FOOD_WASTE_TELEMETRY, String(Boolean(data.foodWasteTelemetryEnabled)));
          }
        } catch {
          // Ignora quota/storage errors
        }
      },
      (err) => {
        console.warn("[PantryDataContext] Errore listener profilo utente:", err);
        triggerAuthTokenRetry(err);
      }
    );

    return () => unsub();
  }, [authState.uid, retryNonce, triggerAuthTokenRetry]);

  const currentPantryId = useMemo(() => {
    const ids = userProfile?.userProfilePantryIds ?? [];
    const preferred = userProfile?.userProfileCurrentPantryId;
    if (preferred && (ids.length === 0 || ids.includes(preferred))) {
      return preferred;
    }
    return ids[0] ?? "";
  }, [userProfile]);

  // 3. Listener live su dispensa, prodotti e lista della spesa della dispensa attiva
  useEffect(() => {
    if (!currentPantryId) return;

    let active = true;

    const unsubPantry = onSnapshot(
      doc(db, "pantries", currentPantryId),
      (snap) => {
        if (!active) return;
        if (snap.exists()) {
          setPantry({ ...(snap.data() as Pantry), pantryId: snap.id });
        }
      },
      (err) => {
        console.warn("[PantryDataContext] Errore listener dispensa:", err);
        triggerAuthTokenRetry(err);
      }
    );

    const productsQuery = query(
      collection(db, "products"),
      where("productPantryId", "==", currentPantryId)
    );

    const unsubProducts = onSnapshot(
      productsQuery,
      (snapshot) => {
        if (!active) return;
        const nextProducts: Product[] = [];
        const dirtyZeroQtyIds: string[] = [];

        snapshot.forEach((docSnap) => {
          const raw: Product = {
            ...(docSnap.data() as Product),
            productId: docSnap.id,
          };
          if (hasStaleZeroQuantityState(raw)) {
            nextProducts.push(sanitizeZeroQuantityProduct(raw));
            if (!cleanedProductIdsRef.current.has(docSnap.id)) {
              cleanedProductIdsRef.current.add(docSnap.id);
              dirtyZeroQtyIds.push(docSnap.id);
            }
          } else {
            nextProducts.push(raw);
          }
        });

        setProducts(nextProducts);
        setLoadedProductsForPantry(currentPantryId);

        // Salva in IndexedDB in background (non bloccante)
        void saveCachedProducts(currentPantryId, nextProducts);

        // Auto-pulizia una tantum dei documenti sporchi a quantità 0 già presenti su Firestore
        if (dirtyZeroQtyIds.length > 0 && typeof navigator !== "undefined" && navigator.onLine) {
          Promise.allSettled(
            dirtyZeroQtyIds.map((id) =>
              updateDoc(doc(db, "products", id), {
                ...ZERO_QUANTITY_RESET_FIELDS,
                productUpdatedAt: serverTimestamp(),
              })
            )
          ).catch((err) => console.warn("[PantryDataContext] Pulizia stato zero:", err));
        }

        // Auto-assegnazione icone mancanti al massimo 1 volta per sessione per dispensa in singolo batch
        if (
          !iconAssignedPantriesRef.current.has(currentPantryId) &&
          typeof navigator !== "undefined" &&
          navigator.onLine &&
          nextProducts.some((p) => !p.productIcon || p.productIcon.trim() === "")
        ) {
          iconAssignedPantriesRef.current.add(currentPantryId);
          autoAssignIconsToPantryProducts(currentPantryId, nextProducts).catch((err) =>
            console.warn("[PantryDataContext] Auto-assegnazione icone:", err)
          );
        }
      },
      async (err) => {
        console.warn("[PantryDataContext] Fallback IndexedDB prodotti:", err);
        triggerAuthTokenRetry(err);
        const cached = await getCachedProducts(currentPantryId);
        if (active) {
          setProducts(cached.map((p) => sanitizeZeroQuantityProduct(p as Product)));
          setLoadedProductsForPantry(currentPantryId);
        }
      }
    );

    const shoppingQuery = query(
      collection(db, "shoppingListItems"),
      where("listItemPantryId", "==", currentPantryId)
    );

    const unsubShopping = onSnapshot(
      shoppingQuery,
      (snapshot) => {
        if (!active) return;
        const nextItems: ShoppingListItem[] = [];
        snapshot.forEach((docSnap) => {
          nextItems.push({
            ...(docSnap.data() as ShoppingListItem),
            listItemId: docSnap.id,
          });
        });

        setShoppingListItems(nextItems);
        setLoadedShoppingForPantry(currentPantryId);

        // Salva in IndexedDB in background
        void saveCachedShoppingItems(currentPantryId, nextItems);
      },
      async (err) => {
        console.warn("[PantryDataContext] Fallback IndexedDB spesa:", err);
        triggerAuthTokenRetry(err);
        const cached = await getCachedShoppingItems(currentPantryId);
        if (active) {
          setShoppingListItems(cached as ShoppingListItem[]);
          setLoadedShoppingForPantry(currentPantryId);
        }
      }
    );

    return () => {
      active = false;
      unsubPantry();
      unsubProducts();
      unsubShopping();
    };
  }, [currentPantryId, retryNonce, triggerAuthTokenRetry]);

  const patchProductLocally = useCallback((productId: string, patch: Partial<Product>) => {
    setProducts((prev) =>
      prev.map((p) => {
        if (p.productId !== productId) return p;
        const merged = { ...p, ...patch };
        if (patch.productQuantity !== undefined && patch.productQuantity <= 0) {
          return sanitizeZeroQuantityProduct(merged);
        }
        return merged;
      })
    );
  }, []);

  const removeProductLocally = useCallback((productId: string) => {
    setProducts((prev) => prev.filter((p) => p.productId !== productId));
  }, []);

  const patchShoppingItemLocally = useCallback(
    (listItemId: string, patch: Partial<ShoppingListItem>) => {
      setShoppingListItems((prev) =>
        prev.map((it) => (it.listItemId === listItemId ? { ...it, ...patch } : it))
      );
    },
    []
  );

  const removeShoppingItemLocally = useCallback((listItemId: string) => {
    setShoppingListItems((prev) => prev.filter((it) => it.listItemId !== listItemId));
  }, []);

  const restoreShoppingItemLocally = useCallback((item: ShoppingListItem) => {
    setShoppingListItems((prev) => {
      if (prev.some((it) => it.listItemId === item.listItemId)) return prev;
      return [item, ...prev];
    });
  }, []);

  const updatePantryCategoriesLocally = useCallback((categories: string[]) => {
    setPantry((prev) => (prev ? { ...prev, pantryCategories: categories } : prev));
  }, []);

  const updatePantryCategoryIconsLocally = useCallback((icons: Record<string, string>) => {
    setPantry((prev) => (prev ? { ...prev, pantryCategoryIcons: icons } : prev));
  }, []);

  const pantryCategories = useMemo(() => {
    if (pantry?.pantryCategories && pantry.pantryCategories.length > 0) {
      return pantry.pantryCategories;
    }
    return DEFAULT_PANTRY_CATEGORIES;
  }, [pantry]);

  const pantryCategoryIcons = useMemo(() => {
    return pantry?.pantryCategoryIcons ?? {};
  }, [pantry]);

  const isLoadingProducts = Boolean(
    !currentPantryId || loadedProductsForPantry !== currentPantryId
  );
  const isLoadingShoppingList = Boolean(
    !currentPantryId || loadedShoppingForPantry !== currentPantryId
  );

  const value = useMemo<PantryDataContextValue>(
    () => ({
      userId: authState.uid,
      userEmail: authState.email,
      userDisplayName:
        userProfile?.userProfileName ||
        authState.displayName ||
        authState.email?.split("@")[0] ||
        "Utente",
      userProfile,
      currentPantryId,
      pantry,
      pantryName: pantry?.pantryName || "",
      pantryCategories,
      pantryCategoryIcons,
      products,
      shoppingListItems,
      isLoadingProducts,
      isLoadingShoppingList,
      patchProductLocally,
      removeProductLocally,
      patchShoppingItemLocally,
      removeShoppingItemLocally,
      restoreShoppingItemLocally,
      updatePantryCategoriesLocally,
      updatePantryCategoryIconsLocally,
    }),
    [
      authState.uid,
      authState.email,
      authState.displayName,
      userProfile,
      currentPantryId,
      pantry,
      pantryCategories,
      pantryCategoryIcons,
      products,
      shoppingListItems,
      isLoadingProducts,
      isLoadingShoppingList,
      patchProductLocally,
      removeProductLocally,
      patchShoppingItemLocally,
      removeShoppingItemLocally,
      restoreShoppingItemLocally,
      updatePantryCategoriesLocally,
      updatePantryCategoryIconsLocally,
    ]
  );

  return <PantryDataContext.Provider value={value}>{children}</PantryDataContext.Provider>;
}

export function useOptionalPantryData(): PantryDataContextValue | undefined {
  return useContext(PantryDataContext);
}

export function usePantryData(): PantryDataContextValue {
  const ctx = useContext(PantryDataContext);
  if (!ctx) {
    throw new Error("usePantryData must be used within a PantryDataProvider");
  }
  return ctx;
}
