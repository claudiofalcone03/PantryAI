"use client";

import React, { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  deleteCompletedShoppingListItems,
  clearAllShoppingListItems,
} from "@/lib/firestore/shoppingList";
import { type Product } from "@/types/firestore/productType";
import { usePantryData } from "@/context/PantryDataContext";
import { ShoppingListTopBar } from "@/components/layout/ShoppingListTopBar";
import { ProductAddPopup } from "@/components/popups/ProductAddPopup";
import { ShoppingListItem } from "@/components/items/ShoppingListItem";
import { ShoppingListItemSkeleton } from "@/components/skeletons/ShoppingListItemSkeleton";
import { Skeleton } from "@/components/ui/Skeleton";
import { AddToShoppingListDesktopModal } from "@/components/popups/AddToShoppingListDesktopModal";
import { Search, Plus, Camera, Trash2 } from "lucide-react";
import { getCategoryIcon } from "@/lib/utils/foodIcons";
import { FoodIcon } from "@/components/ui/FoodIcon";

const BarcodeScannerPopup = dynamic(
  () => import("@/components/popups/BarcodeScannerPopup").then((mod) => mod.BarcodeScannerPopup),
  { ssr: false }
);

export default function ListaSpesaPage() {
  const {
    currentPantryId,
    pantryName,
    pantryCategories,
    pantryCategoryIcons,
    products,
    shoppingListItems: listItems,
    isLoadingShoppingList,
    removeShoppingItemLocally,
  } = usePantryData();

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const [isAddPopUpOpen, setAddPopUpOpen] = useState(false);
  const [isDesktopAddModalOpen, setIsDesktopAddModalOpen] = useState(false);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [scannedProductName, setScannedProductName] = useState("");
  const [scannedCarbonFootprint, setScannedCarbonFootprint] = useState<number | null>(null);
  const [statusAnnouncement, setStatusAnnouncement] = useState("");

  // Mappa O(1) per collegare ogni voce spesa al prodotto in dispensa
  const productById = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of products) {
      if (p.productId) {
        map.set(p.productId, p);
      }
    }
    return map;
  }, [products]);

  const itemsWithProduct = useMemo(() => {
    return listItems.map((item) => ({
      item,
      product: item.listItemProductId ? productById.get(item.listItemProductId) : undefined,
    }));
  }, [listItems, productById]);

  // Estrazione categorie dai prodotti che sono nella lista
  const categories = useMemo(() => {
    const cates = itemsWithProduct
      .map((x) => x.product?.productCategory)
      .filter(Boolean) as string[];
    return Array.from(new Set(cates)).sort();
  }, [itemsWithProduct]);

  // Ricerca e filtro
  const filteredItems = useMemo(() => {
    const qLower = searchQuery.toLowerCase();
    return itemsWithProduct.filter((x) => {
      const matchesSearch = x.item.listItemName.toLowerCase().includes(qLower);
      const matchesCategory =
        selectedCategory === "" || x.product?.productCategory === selectedCategory;
      return matchesSearch && matchesCategory;
    });
  }, [itemsWithProduct, searchQuery, selectedCategory]);

  const hasPurchasedItems = useMemo(
    () => listItems.some((item) => item.listItemStatus === "purchased"),
    [listItems]
  );

  const handleDeleteCompleted = async () => {
    if (!currentPantryId) return;
    const purchasedItems = listItems.filter((i) => i.listItemStatus === "purchased");
    if (purchasedItems.length === 0) return;
    if (
      !window.confirm(
        `Vuoi rimuovere i ${purchasedItems.length} articoli acquistati dalla lista della spesa?`
      )
    )
      return;

    purchasedItems.forEach((it) => removeShoppingItemLocally(it.listItemId));
    try {
      await deleteCompletedShoppingListItems(currentPantryId);
    } catch (err) {
      console.error("Errore eliminazione articoli acquistati:", err);
    }
  };

  const handleClearAll = async () => {
    if (!currentPantryId || listItems.length === 0) return;
    if (
      !window.confirm(
        "Attenzione: vuoi davvero eliminare TUTTI gli articoli dalla lista della spesa?"
      )
    )
      return;

    listItems.forEach((it) => removeShoppingItemLocally(it.listItemId));
    try {
      await clearAllShoppingListItems(currentPantryId);
    } catch (err) {
      console.error("Errore svuotamento totale lista della spesa:", err);
    }
  };

  if (isLoadingShoppingList && listItems.length === 0) {
    return (
      <div className="flex flex-col min-h-screen bg-zinc-50 dark:bg-zinc-950">
        <div className="md:hidden">
          <ShoppingListTopBar pantryName={pantryName || "Lista Spesa"} />
        </div>
        <main className="flex-1 p-3 sm:p-6 w-full max-w-5xl mx-auto flex flex-col gap-4">
          <div className="hidden md:flex items-center justify-between pb-2">
            <Skeleton className="h-8 w-48 rounded-xl" />
            <div className="flex items-center gap-2">
              <Skeleton className="h-9 w-36 rounded-xl" />
              <Skeleton className="h-9 w-9 rounded-xl" />
              <Skeleton className="h-9 w-9 rounded-xl" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-11 w-full rounded-2xl" />
          </div>
          <div className="flex gap-2 overflow-x-hidden pb-1">
            <Skeleton className="h-8 w-16 rounded-full" />
            <Skeleton className="h-8 w-24 rounded-full" />
            <Skeleton className="h-8 w-28 rounded-full" />
          </div>
          <div className="flex-1 overflow-y-auto pb-24 space-y-2.5">
            <ShoppingListItemSkeleton />
            <ShoppingListItemSkeleton />
            <ShoppingListItemSkeleton />
            <ShoppingListItemSkeleton />
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 h-full max-h-screen overflow-hidden bg-zinc-50 dark:bg-zinc-950">
      {/* Regione accessibile per annunci di rimozione articoli */}
      <p role="status" className="sr-only">
        {statusAnnouncement}
      </p>

      {/* Mobile TopBar (nascosta su desktop >= md) */}
      <div className="md:hidden shrink-0">
        <ShoppingListTopBar
          pantryName={pantryName || "Lista Spesa"}
          onAddProduct={() => {
            setScannedProductName("");
            setScannedCarbonFootprint(null);
            setAddPopUpOpen(true);
          }}
          onScanClick={() => setIsScannerOpen(true)}
          onDeleteCompleted={handleDeleteCompleted}
          onClearAll={handleClearAll}
          hasPurchasedItems={hasPurchasedItems}
          totalItemsCount={listItems.length}
        />
      </div>

      {/* Desktop Header coerente con /inventario - PERMANENTEMENTE ANCORATO: shrink-0 */}
      <header className="hidden md:flex items-center justify-between py-4 px-6 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shrink-0 z-20">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
            {pantryName || "Lista Spesa"}
          </h1>
          <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60">
            {listItems.length} da acquistare
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          {listItems.length > 0 && (
            <div className="flex items-center gap-1.5 border-r border-zinc-200 dark:border-zinc-700/60 pr-2.5">
              {hasPurchasedItems && (
                <button
                  type="button"
                  onClick={handleDeleteCompleted}
                  title="Elimina articoli acquistati dalla lista"
                  className="px-3 py-2 text-xs font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-white bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-xl transition-colors cursor-pointer"
                >
                  Rimuovi Acquistati
                </button>
              )}
              <button
                type="button"
                onClick={handleClearAll}
                title="Svuota l'intera lista della spesa"
                className="p-2 text-zinc-500 hover:text-rose-600 dark:text-zinc-400 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl transition-colors cursor-pointer"
              >
                <Trash2 className="w-4.5 h-4.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setIsDesktopAddModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 active:scale-98 text-white text-sm font-semibold rounded-xl shadow-xs transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Aggiungi alla Spesa</span>
          </button>

          <button
            type="button"
            onClick={() => setIsScannerOpen(true)}
            title="Scansiona codice a barre o Smart Vision"
            className="p-2 text-zinc-600 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-white bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors shadow-2xs cursor-pointer"
          >
            <Camera className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Blocco Ricerca & Categorie: PERMANENTEMENTE ANCORATO (shrink-0) */}
      <div className="shrink-0 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-zinc-950 px-3 sm:px-6 pt-3 pb-3 z-10">
        <div className="w-full max-w-5xl mx-auto flex flex-col gap-3">
          {/* Barra di ricerca */}
          <search className="relative w-full">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Search className="h-5 w-5 text-zinc-400" />
            </div>
            <input
              type="search"
              enterKeyHint="search"
              aria-label="Cerca nella lista spesa"
              className="block w-full pl-10 pr-3 py-2.5 sm:py-3 border border-zinc-200 dark:border-zinc-800 rounded-2xl leading-5 bg-white dark:bg-zinc-900 placeholder-zinc-400 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm transition-colors shadow-2xs"
              placeholder="Cerca nella lista spesa..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </search>

          {/* Filtro Categorie con Emoji */}
          {categories.length > 0 && (
            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide -mx-3 px-3 sm:mx-0 sm:px-0">
              <button
                type="button"
                onClick={() => setSelectedCategory("")}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors border cursor-pointer touch-manipulation ${
                  selectedCategory === ""
                    ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                    : "bg-white text-zinc-600 border-zinc-200 hover:bg-zinc-50 dark:bg-zinc-900 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800"
                }`}
              >
                Tutte
              </button>
              {categories.map((cat) => {
                const categoryIcon = getCategoryIcon(cat, pantryCategoryIcons[cat]);
                return (
                  <button
                    type="button"
                    key={cat}
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors border flex items-center gap-1.5 cursor-pointer touch-manipulation ${
                      selectedCategory === cat
                        ? "bg-emerald-600 text-white border-emerald-600 shadow-xs font-semibold"
                        : "bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50 dark:bg-zinc-900 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    }`}
                  >
                    <FoodIcon icon={categoryIcon} size={16} />
                    <span>{cat}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Area Lista Elementi Spesa: L'UNICA AREA CHE SCORRE */}
      <main className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-6 pb-28 md:pb-6 w-full max-w-5xl mx-auto flex flex-col gap-3.5">
        {filteredItems.length === 0 ? (
          <div className="text-center py-12 bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 rounded-3xl p-8 max-w-lg mx-auto shadow-2xs">
            <div className="w-12 h-12 rounded-2xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center mx-auto mb-3 text-2xl">
              🛒
            </div>
            <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200 mb-1">
              {searchQuery || selectedCategory
                ? "Nessun articolo trovato"
                : "La tua lista della spesa è vuota"}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {searchQuery || selectedCategory
                ? "Prova a cambiare i filtri o la parola cercata."
                : "Aggiungi prodotti con il pulsante + o direttamente dalla Dispensa."}
            </p>
          </div>
        ) : (
          <ul role="list" className="pb-24 flex flex-col gap-2.5">
            {filteredItems.map(({ item, product }) => (
              <ShoppingListItem
                key={item.listItemId}
                item={item}
                product={product}
                onAnnounce={setStatusAnnouncement}
              />
            ))}
          </ul>
        )}
      </main>

      <ProductAddPopup
        isOpen={isAddPopUpOpen}
        onClose={() => setAddPopUpOpen(false)}
        pantryId={currentPantryId}
        pantryCategories={pantryCategories}
        addToShoppingListByDefault={true}
        isShoppingListMode={true}
        initialName={scannedProductName}
        initialCarbonFootprint={scannedCarbonFootprint}
      />

      <BarcodeScannerPopup
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onScanSuccess={(name, carbonFootprint) => {
          setScannedProductName(name);
          setScannedCarbonFootprint(carbonFootprint ?? null);
          setIsScannerOpen(false);
          setAddPopUpOpen(true);
        }}
      />

      <AddToShoppingListDesktopModal
        isOpen={isDesktopAddModalOpen}
        onClose={() => setIsDesktopAddModalOpen(false)}
        pantryProducts={products}
        currentShoppingList={listItems}
        pantryId={currentPantryId}
        onProductAdded={() => {}}
        onCreateNewProduct={(initialQuery) => {
          setScannedProductName(initialQuery || "");
          setScannedCarbonFootprint(null);
          setIsDesktopAddModalOpen(false);
          setAddPopUpOpen(true);
        }}
      />
    </div>
  );
}
