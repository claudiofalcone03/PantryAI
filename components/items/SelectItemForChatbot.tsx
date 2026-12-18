"use client";

import React, { useId, useMemo, useState } from "react";
import { X, Check, Search } from "lucide-react";
import type { Product } from "@/types/firestore/productType";
import { ModalDialog } from "@/components/ui/ModalDialog";

type PantryItemsModalProps = {
  isOpen: boolean;
  onClose: () => void;
  pantryItems: Product[];
  selectedItems: Set<string>;
  toggleItemSelection: (productId: string) => void;
  onGenerate: () => void;
};

const NON_FOOD_CATEGORY_REGEX =
  /\b(casa|pulizi|igien|detersiv|bagno|bucato|lavatric|lavastovigli|cura persona|persona|animal|cartoleri|ferrament|farmac)/i;

const NON_FOOD_NAME_REGEX =
  /\b(scottex|ajax|detersiv|candeggina|ammorbident|sgrassator|acchiappacolor|sacchett[io]\s*(spazzatura|immondizia|umido)?|carta\s*(igienica|casa|cucina|forno|alluminio)|pellicola|spugn[ae]|sapone|shampoo|bagnoschiuma|dentifricio|deodorante|fazzoletti|tovaglioli|guanti|lampadina|pile|batterie|anticalcare|brillantante|pastiglie\s*lavastoviglie)/i;

function isLikelyNonFoodProduct(item: Product): boolean {
  const cat = (item.productCategory || "").trim();
  const name = (item.productName || "").trim();
  return NON_FOOD_CATEGORY_REGEX.test(cat) || NON_FOOD_NAME_REGEX.test(name);
}

export default function SelectItemForChatbot({
  isOpen,
  onClose,
  pantryItems,
  selectedItems,
  toggleItemSelection,
  onGenerate,
}: PantryItemsModalProps) {
  const titleId = useId();
  const [searchQuery, setSearchQuery] = useState("");
  const [includeHousehold, setIncludeHousehold] = useState(false);

  const { visibleItems, hiddenNonFoodCount } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered: Product[] = [];
    let hiddenCount = 0;

    for (const item of pantryItems) {
      const isNonFood = isLikelyNonFoodProduct(item);
      if (isNonFood && !includeHousehold && !selectedItems.has(item.productId || "")) {
        hiddenCount += 1;
        continue;
      }
      if (
        !q ||
        (item.productName || "").toLowerCase().includes(q) ||
        (item.productCategory || "").toLowerCase().includes(q)
      ) {
        filtered.push(item);
      }
    }

    filtered.sort((a, b) =>
      (a.productName || "").localeCompare(b.productName || "", "it", { sensitivity: "base" })
    );

    return { visibleItems: filtered, hiddenNonFoodCount: hiddenCount };
  }, [pantryItems, searchQuery, includeHousehold, selectedItems]);

  return (
    <ModalDialog isOpen={isOpen} onClose={onClose} labelledBy={titleId} maxWidthClass="sm:max-w-md">
      <div className="flex flex-col max-h-[85dvh]">
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 shrink-0">
          <div>
            <h2 id={titleId} className="text-base sm:text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              Seleziona gli ingredienti
            </h2>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              {visibleItems.length} alimenti ordinati A–Z
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi selezione ingredienti"
            title="Chiudi"
            className="p-2 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-full transition-colors cursor-pointer"
          >
            <X className="w-5 h-5 text-zinc-500 dark:text-zinc-400" />
          </button>
        </div>

        {/* Ricerca & Toggle articoli casa */}
        <div className="px-4 pt-3 pb-2 space-y-2 border-b border-zinc-100 dark:border-zinc-800/80 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cerca ingrediente..."
              aria-label="Cerca ingrediente in dispensa"
              autoFocus
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/80 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          {(hiddenNonFoodCount > 0 || includeHousehold) && (
            <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
              <span>
                {includeHousehold
                  ? "Mostrando anche prodotti non alimentari"
                  : `${hiddenNonFoodCount} articoli casa/pulizia nascosti`}
              </span>
              <button
                type="button"
                onClick={() => setIncludeHousehold((prev) => !prev)}
                className="font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                {includeHousehold ? "Nascondi non alimentari" : "Mostra tutti"}
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-2 overscroll-contain">
          {visibleItems.length === 0 ? (
            <p className="text-center text-zinc-500 dark:text-zinc-400 text-sm py-6">
              {searchQuery
                ? "Nessun ingrediente corrisponde alla ricerca."
                : "Caricamento in corso o dispensa vuota..."}
            </p>
          ) : (
            visibleItems.map((item) => {
              const isSelected = Boolean(item.productId && selectedItems.has(item.productId));
              return (
                <label
                  key={item.productId}
                  className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                    isSelected
                      ? "bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-400 dark:border-emerald-700"
                      : "border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
                      isSelected
                        ? "bg-emerald-600 border-emerald-600"
                        : "border-zinc-300 dark:border-zinc-600"
                    }`}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5 text-white" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm text-zinc-900 dark:text-zinc-100 truncate">
                      {item.productName}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                      Quantità: {item.productQuantity} {item.productUnitOfMeasure || ""}
                      {item.productCategory ? ` • ${item.productCategory}` : ""}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={isSelected}
                    onChange={() => item.productId && toggleItemSelection(item.productId)}
                  />
                </label>
              );
            })
          )}
        </div>

        <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 shrink-0">
          <button
            type="button"
            onClick={onGenerate}
            disabled={selectedItems.size === 0}
            className="w-full py-2.5 bg-emerald-600 text-white rounded-xl font-semibold text-sm disabled:opacity-50 hover:bg-emerald-700 transition-colors cursor-pointer"
          >
            Genera Ricetta ({selectedItems.size})
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
