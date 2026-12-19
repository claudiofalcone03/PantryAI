"use client";

import React, { useState, useMemo, useId } from "react";
import {
  X,
  ShoppingCart,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Plus,
  CheckSquare,
  Square,
} from "lucide-react";
import type { WeeklyMealPlan } from "@/types/firestore/mealPlanType";
import type { Product } from "@/types/firestore/productType";
import { addRawItemToShoppingList } from "@/lib/firestore/shoppingList";
import { ModalDialog } from "@/components/ui/ModalDialog";

interface WeeklyShoppingReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  weekPlan: WeeklyMealPlan | null;
  pantryProducts: Product[];
  pantryId: string | null;
}

interface AggregatedIngredient {
  id: string;
  name: string;
  quantities: string[];
  usedInMeals: string[];
  inPantry: boolean;
  matchedPantryName?: string;
  matchedPantryQty?: number;
}

export const WeeklyShoppingReviewModal: React.FC<WeeklyShoppingReviewModalProps> = ({
  isOpen,
  onClose,
  weekPlan,
  pantryProducts,
  pantryId,
}) => {
  const titleId = useId();
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [filterMode, setFilterMode] = useState<"all" | "missing" | "available">("missing");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successCount, setSuccessCount] = useState<number | null>(null);

  // Aggrega gli ingredienti di tutta la settimana e li confronta con la dispensa
  const aggregatedIngredients = useMemo<AggregatedIngredient[]>(() => {
    if (!weekPlan || !weekPlan.days) return [];

    const map = new Map<string, AggregatedIngredient>();

    // Normalizzazione per matching
    const normalize = (str: string) =>
      str.toLowerCase().trim().replace(/[.,/#!$%^&*;:{}=\-_`~()]/g, "");

    Object.values(weekPlan.days).forEach((dayPlan) => {
      if (!dayPlan.slots) return;

      Object.values(dayPlan.slots).forEach((slot) => {
        if (!slot || !slot.ingredients || slot.ingredients.length === 0) return;

        slot.ingredients.forEach((ing) => {
          if (!ing.name || !ing.name.trim()) return;

          const key = normalize(ing.name);
          const existing = map.get(key);
          const mealRef = `${dayPlan.dayName} (${slot.recipeTitle})`;

          if (existing) {
            if (ing.quantity && !existing.quantities.includes(ing.quantity)) {
              existing.quantities.push(ing.quantity);
            }
            if (!existing.usedInMeals.includes(mealRef)) {
              existing.usedInMeals.push(mealRef);
            }
          } else {
            // Verifica disponibilità in dispensa
            const matchedPantry = pantryProducts.find((p) => {
              const pName = normalize(p.productName);
              return pName === key || pName.includes(key) || key.includes(pName);
            });

            const inPantry = !!matchedPantry && matchedPantry.productQuantity > 0;

            map.set(key, {
              id: key,
              name: ing.name.trim(),
              quantities: ing.quantity ? [ing.quantity] : [],
              usedInMeals: [mealRef],
              inPantry,
              matchedPantryName: matchedPantry?.productName,
              matchedPantryQty: matchedPantry?.productQuantity,
            });
          }
        });
      });
    });

    return Array.from(map.values());
  }, [weekPlan, pantryProducts]);

  // Seleziona di default solo gli ingredienti mancanti alla prima apertura
  React.useEffect(() => {
    if (isOpen && aggregatedIngredients.length > 0) {
      const initialMissing = new Set<string>();
      aggregatedIngredients.forEach((item) => {
        if (!item.inPantry) {
          initialMissing.add(item.id);
        }
      });
      setSelectedIds(initialMissing);
      setSuccessCount(null);
    }
  }, [isOpen, aggregatedIngredients]);

  if (!isOpen) return null;

  const toggleItem = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleSelectAllMissing = () => {
    const next = new Set<string>();
    aggregatedIngredients.forEach((item) => {
      if (!item.inPantry) next.add(item.id);
    });
    setSelectedIds(next);
  };

  const handleSelectAll = () => {
    const next = new Set<string>();
    aggregatedIngredients.forEach((item) => next.add(item.id));
    setSelectedIds(next);
  };

  const handleDeselectAll = () => {
    setSelectedIds(new Set());
  };

  const filteredItems = aggregatedIngredients.filter((item) => {
    if (filterMode === "missing") return !item.inPantry;
    if (filterMode === "available") return item.inPantry;
    return true;
  });

  const missingCount = aggregatedIngredients.filter((i) => !i.inPantry).length;
  const inPantryCount = aggregatedIngredients.filter((i) => i.inPantry).length;

  const handleAddToShoppingList = async () => {
    if (!pantryId || selectedIds.size === 0) return;

    setIsSubmitting(true);
    try {
      const itemsToAdd = aggregatedIngredients.filter((i) => selectedIds.has(i.id));

      for (const item of itemsToAdd) {
        const qtyLabel = item.quantities.length > 0 ? item.quantities.join(", ") : undefined;
        await addRawItemToShoppingList(pantryId, item.name, {
          unit: qtyLabel,
        });
      }

      setSuccessCount(itemsToAdd.length);
      window.dispatchEvent(new Event("shopping-list-updated"));
      window.dispatchEvent(new Event("inventory-updated"));

      setTimeout(() => {
        onClose();
      }, 1800);
    } catch (err) {
      console.error("Errore aggiunta spesa settimanale:", err);
      alert("Si è verificato un errore durante l'invio alla lista della spesa.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={onClose}
      labelledBy={titleId}
      maxWidthClass="sm:max-w-xl"
    >
      {/* Header modale */}
      <div className="shrink-0 flex items-center justify-between px-5 sm:px-6 py-4 border-b border-zinc-200/80 dark:border-zinc-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <ShoppingCart className="w-5 h-5" />
          </div>
          <div>
            <h1
              id={titleId}
              className="text-lg font-bold text-zinc-900 dark:text-zinc-100"
            >
              Spesa per la Settimana
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Incrocia i pasti pianificati con le giacenze attuali in dispensa
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Chiudi revisione spesa"
          className="p-2 rounded-full text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Banner statistiche / contatori */}
      <div className="shrink-0 grid grid-cols-3 divide-x divide-zinc-200 dark:divide-zinc-800 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50">
        <button
          type="button"
          onClick={() => setFilterMode("missing")}
          className={`py-3 px-2 text-center transition-colors cursor-pointer ${
            filterMode === "missing" ? "bg-white dark:bg-zinc-900 shadow-xs font-semibold" : "hover:bg-zinc-100/70 dark:hover:bg-zinc-800/40"
          }`}
        >
          <span className="block text-base font-bold text-rose-600 dark:text-rose-400">
            {missingCount}
          </span>
          <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Da Acquistare</span>
        </button>

        <button
          type="button"
          onClick={() => setFilterMode("available")}
          className={`py-3 px-2 text-center transition-colors cursor-pointer ${
            filterMode === "available" ? "bg-white dark:bg-zinc-900 shadow-xs font-semibold" : "hover:bg-zinc-100/70 dark:hover:bg-zinc-800/40"
          }`}
        >
          <span className="block text-base font-bold text-emerald-600 dark:text-emerald-400">
            {inPantryCount}
          </span>
          <span className="text-[11px] text-zinc-500 dark:text-zinc-400">In Dispensa</span>
        </button>

        <button
          type="button"
          onClick={() => setFilterMode("all")}
          className={`py-3 px-2 text-center transition-colors cursor-pointer ${
            filterMode === "all" ? "bg-white dark:bg-zinc-900 shadow-xs font-semibold" : "hover:bg-zinc-100/70 dark:hover:bg-zinc-800/40"
          }`}
        >
          <span className="block text-base font-bold text-zinc-900 dark:text-zinc-100">
            {aggregatedIngredients.length}
          </span>
          <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Totale Articoli</span>
        </button>
      </div>

      {/* Toolbar filtri e selezione */}
      <div className="shrink-0 px-5 sm:px-6 py-2.5 bg-zinc-50/90 dark:bg-zinc-800/40 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-xs">
        <span className="text-zinc-500 dark:text-zinc-400">
          Selezionati: <b className="text-zinc-900 dark:text-zinc-100">{selectedIds.size}</b> su {filteredItems.length}
        </span>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleSelectAllMissing}
            className="text-emerald-600 dark:text-emerald-400 hover:underline font-medium cursor-pointer"
          >
            Solo mancanti
          </button>
          <span className="text-zinc-300 dark:text-zinc-700">|</span>
          <button
            type="button"
            onClick={handleSelectAll}
            className="text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 font-medium cursor-pointer"
          >
            Tutti
          </button>
          <span className="text-zinc-300 dark:text-zinc-700">|</span>
          <button
            type="button"
            onClick={handleDeselectAll}
            className="text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 font-medium cursor-pointer"
          >
            Deseleziona
          </button>
        </div>
      </div>

      {/* Lista degli ingredienti */}
      <div className="p-5 sm:p-6 flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-2">
          {filteredItems.length > 0 ? (
            filteredItems.map((item) => {
              const isChecked = selectedIds.has(item.id);

              return (
                <div
                  key={item.id}
                  onClick={() => toggleItem(item.id)}
                  className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                    isChecked
                      ? "border-primary/50 bg-primary/5 shadow-xs"
                      : "border-border/80 bg-background hover:bg-muted/30"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      className="text-primary shrink-0"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleItem(item.id);
                      }}
                    >
                      {isChecked ? (
                        <CheckSquare className="w-5 h-5 text-primary" />
                      ) : (
                        <Square className="w-5 h-5 text-muted-foreground" />
                      )}
                    </button>

                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-foreground truncate">
                          {item.name}
                        </span>
                        {item.quantities.length > 0 && (
                          <span className="text-xs text-muted-foreground font-medium">
                            ({item.quantities.join(", ")})
                          </span>
                        )}
                      </div>

                      <div className="text-[11px] text-muted-foreground truncate">
                        Pasti: {item.usedInMeals.join(" • ")}
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    {item.inPantry ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                        <CheckCircle2 className="w-3 h-3" />
                        In dispensa ({item.matchedPantryQty})
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                        <AlertCircle className="w-3 h-3" />
                        Mancante
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          ) : (
            <div className="text-center py-12 text-muted-foreground space-y-2">
              <CheckCircle2 className="w-10 h-10 mx-auto text-emerald-500/60" />
              <p className="text-sm font-medium">Nessun ingrediente in questa categoria.</p>
              <p className="text-xs">Tutti i prodotti necessari sono già in dispensa o selezionati!</p>
            </div>
          )}
        </div>

        {/* Footer con azione di invio */}
      <div className="shrink-0 p-4 px-5 sm:px-6 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-between gap-3">
        <div className="text-xs text-zinc-500 dark:text-zinc-400 hidden sm:block">
          {successCount !== null ? (
            <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
              <CheckCircle2 className="w-4 h-4" /> Aggiunti {successCount} prodotti alla spesa!
            </span>
          ) : (
            <span>I prodotti selezionati verranno salvati nella lista della spesa.</span>
          )}
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            Annulla
          </button>

          <button
            type="button"
            disabled={isSubmitting || selectedIds.size === 0 || !pantryId}
            onClick={handleAddToShoppingList}
            className="flex-2 sm:flex-none px-5 py-2.5 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-semibold disabled:opacity-50 transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Invio in corso...
              </>
            ) : successCount !== null ? (
              <>
                <CheckCircle2 className="w-4 h-4" />
                Aggiunti alla Spesa!
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" />
                Aggiungi alla Spesa ({selectedIds.size})
              </>
            )}
          </button>
        </div>
      </div>
    </ModalDialog>
  );
};
