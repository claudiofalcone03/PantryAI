"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { Check, Hand, Trash2, Loader2, StickyNote } from "lucide-react";
import type { ShoppingListItem as ShoppingListItemType } from "@/types/firestore/shoppingListItemType";
import type { Product } from "@/types/firestore/productType";
import {
  updateShoppingListItemStatus,
  deleteShoppingListItem,
  updateShoppingListItemNote,
} from "@/lib/firestore/shoppingList";
import { auth } from "@/lib/firebase";
import { enqueueOfflineMutation } from "@/lib/offline/indexedDb";
import { getFoodIcon } from "@/lib/utils/foodIcons";
import { FoodIcon } from "@/components/ui/FoodIcon";
import { ShoppingListItemNoteModal } from "@/components/popups/ShoppingListItemNoteModal";
import { usePantryData } from "@/context/PantryDataContext";

interface ShoppingListItemProps {
  item: ShoppingListItemType;
  product?: Product;
  onAnnounce?: (message: string) => void;
}

export const ShoppingListItem = React.memo(function ShoppingListItem({
  item,
  product,
  onAnnounce,
}: ShoppingListItemProps) {
  const {
    patchShoppingItemLocally,
    removeShoppingItemLocally,
    restoreShoppingItemLocally,
    patchProductLocally,
  } = usePantryData();

  const [isUpdating, setIsUpdating] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);
  const [isDeepArmed, setIsDeepArmed] = useState(false);
  const [isNoteModalOpen, setIsNoteModalOpen] = useState(false);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const deepZoneRef = useRef<HTMLDivElement | null>(null);
  const committedDeleteRef = useRef(false);

  const isPurchased = item.listItemStatus === "purchased";
  const isReserved = item.listItemStatus === "reserved";
  const currentMemberName =
    auth.currentUser?.displayName || auth.currentUser?.email || "Utente";

  const closeSwipe = useCallback(() => {
    const track = trackRef.current;
    if (track && track.scrollLeft > 0) {
      track.scrollTo({ left: 0, behavior: "smooth" });
    }
  }, []);

  const executeDelete = useCallback(async () => {
    if (committedDeleteRef.current || isDeleting) return;
    committedDeleteRef.current = true;
    setIsDeleting(true);
    setIsRemoving(true);
    onAnnounce?.(`${item.listItemName} rimosso dalla lista della spesa`);

    const associatedProductId = item.listItemProductId || product?.productId || null;

    // Breve attesa per completare il collasso visivo (e su Safari evitare scroll-latching sulla riga sotto)
    const isSafariGestureEnv =
      typeof globalThis !== "undefined" && "GestureEvent" in globalThis;
    const collapseDelay = isSafariGestureEnv ? 260 : 180;

    setTimeout(() => {
      removeShoppingItemLocally(item.listItemId);
      if (associatedProductId) {
        patchProductLocally(associatedProductId, {
          addToShoppingList: false,
          productShoppingListItemId: null,
        });
      }
    }, collapseDelay);

    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await enqueueOfflineMutation({
          type: "DELETE_SHOPPING_ITEM",
          pantryId: item.listItemPantryId || "",
          docId: item.listItemId,
          payload: { productId: associatedProductId },
          createdAt: Date.now(),
        });
      } else {
        await deleteShoppingListItem(
          item.listItemId,
          associatedProductId,
          item.listItemPantryId
        );
      }
    } catch (error) {
      console.error("Errore rimozione elemento dalla spesa:", error);
      // Ripristino sicuro se la scrittura remota fallisce
      committedDeleteRef.current = false;
      setIsDeleting(false);
      setIsRemoving(false);
      restoreShoppingItemLocally(item);
      if (associatedProductId) {
        patchProductLocally(associatedProductId, {
          addToShoppingList: true,
          productShoppingListItemId: item.listItemId,
        });
      }
      closeSwipe();
    }
  }, [
    isDeleting,
    item,
    product?.productId,
    onAnnounce,
    removeShoppingItemLocally,
    restoreShoppingItemLocally,
    patchProductLocally,
    closeSwipe,
  ]);

  // Osserva la zona di swipe profondo (Colonna 3) nel track CSS Scroll Snap
  useEffect(() => {
    const track = trackRef.current;
    const deepZone = deepZoneRef.current;
    if (!track || !deepZone || typeof IntersectionObserver === "undefined") return;

    // Attivo solo su mobile (< 768px)
    if (typeof window !== "undefined" && window.matchMedia("(min-width: 768px)").matches) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (!entry) return;
        const ratio = entry.intersectionRatio;

        setIsDeepArmed(ratio >= 0.35);

        if (ratio >= 0.65 && !committedDeleteRef.current) {
          if (typeof navigator !== "undefined" && navigator.vibrate) {
            navigator.vibrate(15);
          }
          void executeDelete();
        }
      },
      {
        root: track,
        threshold: [0, 0.35, 0.65],
      }
    );

    observer.observe(deepZone);
    return () => observer.disconnect();
  }, [executeDelete]);

  const handleSaveNote = async (newNote: string) => {
    const clean = newNote.trim() || undefined;
    const prevNote = item.listItemNote;
    patchShoppingItemLocally(item.listItemId, { listItemNote: clean });

    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await enqueueOfflineMutation({
          type: "UPDATE_SHOPPING_NOTE",
          pantryId: item.listItemPantryId || "",
          docId: item.listItemId,
          payload: { note: newNote },
          createdAt: Date.now(),
        });
      } else {
        await updateShoppingListItemNote(item.listItemId, newNote);
      }
    } catch (error) {
      console.error("Errore salvataggio nota:", error);
      patchShoppingItemLocally(item.listItemId, { listItemNote: prevNote });
      throw error;
    }
  };

  const handleDeleteNote = async () => {
    const prevNote = item.listItemNote;
    patchShoppingItemLocally(item.listItemId, { listItemNote: undefined });

    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await enqueueOfflineMutation({
          type: "UPDATE_SHOPPING_NOTE",
          pantryId: item.listItemPantryId || "",
          docId: item.listItemId,
          payload: { note: null },
          createdAt: Date.now(),
        });
      } else {
        await updateShoppingListItemNote(item.listItemId, null);
      }
    } catch (error) {
      console.error("Errore rimozione nota:", error);
      patchShoppingItemLocally(item.listItemId, { listItemNote: prevNote });
      throw error;
    }
  };

  const handleTogglePurchased = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isUpdating || isDeleting) return;

    const prevStatus = item.listItemStatus;
    const newStatus = isPurchased ? "toBuy" : "purchased";
    setIsUpdating(true);
    patchShoppingItemLocally(item.listItemId, {
      listItemStatus: newStatus,
      ...(newStatus === "purchased" ? { listItemPurchasedBy: currentMemberName } : {}),
    });

    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await enqueueOfflineMutation({
          type: "SET_SHOPPING_STATUS",
          pantryId: item.listItemPantryId || "",
          docId: item.listItemId,
          payload: { status: newStatus, userName: currentMemberName },
          createdAt: Date.now(),
        });
      } else {
        await updateShoppingListItemStatus(item.listItemId, newStatus, currentMemberName);
      }
    } catch (error) {
      console.error("Errore aggiornamento stato:", error);
      patchShoppingItemLocally(item.listItemId, { listItemStatus: prevStatus });
    } finally {
      setIsUpdating(false);
    }
  };

  const handleToggleReserved = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isUpdating || isDeleting) return;

    const prevStatus = item.listItemStatus;
    const prevReservedBy = item.listItemReservedBy;
    const newStatus = isReserved ? "toBuy" : "reserved";
    setIsUpdating(true);
    patchShoppingItemLocally(item.listItemId, {
      listItemStatus: newStatus,
      ...(newStatus === "reserved" ? { listItemReservedBy: currentMemberName } : {}),
    });

    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await enqueueOfflineMutation({
          type: "SET_SHOPPING_STATUS",
          pantryId: item.listItemPantryId || "",
          docId: item.listItemId,
          payload: { status: newStatus, userName: currentMemberName },
          createdAt: Date.now(),
        });
      } else {
        await updateShoppingListItemStatus(item.listItemId, newStatus, currentMemberName);
      }
    } catch (error) {
      console.error("Errore aggiornamento prenotazione:", error);
      patchShoppingItemLocally(item.listItemId, {
        listItemStatus: prevStatus,
        listItemReservedBy: prevReservedBy,
      });
    } finally {
      setIsUpdating(false);
    }
  };

  const handleDeleteClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    void executeDelete();
  };

  const foodEmoji = getFoodIcon(
    item.listItemName,
    product?.productCategory,
    product?.productIcon
  );

  return (
    <li
      inert={isRemoving ? true : undefined}
      className={`list-none rounded-2xl overflow-hidden transition-all duration-200 ${
        isRemoving ? "max-h-0 opacity-0 scale-y-75 pointer-events-none" : "max-h-48 opacity-100"
      }`}
    >
      {/* Track orizzontale CSS Scroll Snap: [100% Card] [88px Elimina] [100% Swipe Profondo] */}
      <div ref={trackRef} className="shopping-swipe-track rounded-2xl">
        {/* Colonna 1: Scheda Principale */}
        <div
          onClick={closeSwipe}
          style={{ scrollSnapAlign: "start" }}
          className={`flex items-center justify-between p-3 sm:p-3.5 border rounded-2xl shadow-2xs transition-colors group ${
            isPurchased
              ? "bg-zinc-100/90 border-zinc-200 dark:bg-zinc-800/80 dark:border-zinc-700"
              : "bg-white dark:bg-zinc-900 border-zinc-200/90 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700"
          }`}
        >
          {/* Checkbox, icona e nome */}
          <div className="flex items-center gap-2.5 flex-1 min-w-0 pr-2">
            <button
              type="button"
              onClick={handleTogglePurchased}
              disabled={isDeleting}
              aria-label={
                isPurchased
                  ? `Segna ${item.listItemName} come da comprare`
                  : `Segna ${item.listItemName} come acquistato`
              }
              aria-pressed={isPurchased}
              className={`w-7 h-7 rounded-xl border flex items-center justify-center shrink-0 transition-all active:scale-90 touch-manipulation cursor-pointer ${
                isPurchased
                  ? "bg-emerald-600 border-emerald-600 text-white shadow-2xs"
                  : "border-zinc-300 dark:border-zinc-600 bg-white dark:bg-zinc-800 text-transparent hover:border-emerald-500 dark:hover:border-emerald-500"
              }`}
            >
              <Check className="w-4 h-4 stroke-[2.8]" />
            </button>

            {/* Icona alimento */}
            <div
              className={`w-9 h-9 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center shrink-0 select-none shadow-2xs transition-opacity ${
                isPurchased ? "opacity-65" : "opacity-100"
              }`}
            >
              <FoodIcon icon={foodEmoji} size={24} />
            </div>

            <div className="flex flex-col min-w-0 flex-1">
              <span
                className={`font-semibold text-sm sm:text-base truncate transition-colors ${
                  isPurchased
                    ? "text-zinc-400 dark:text-zinc-500 line-through"
                    : "text-zinc-900 dark:text-zinc-100"
                }`}
              >
                {item.listItemName}
              </span>
              {product && (
                <div
                  className={`text-xs transition-colors ${
                    isPurchased
                      ? "text-zinc-400 dark:text-zinc-500"
                      : "text-zinc-500 dark:text-zinc-400"
                  }`}
                >
                  In dispensa: {product.productQuantity} {product.productUnitOfMeasure || "pz"}
                </div>
              )}
              {item.listItemNote && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsNoteModalOpen(true);
                  }}
                  title="Modifica nota del prodotto"
                  className={`mt-1 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg text-left text-xs font-normal border transition-colors cursor-pointer max-w-full touch-manipulation ${
                    isPurchased
                      ? "bg-zinc-100/70 dark:bg-zinc-800/50 border-zinc-200 dark:border-zinc-700 text-zinc-400 dark:text-zinc-500 line-through"
                      : "bg-amber-50/80 dark:bg-amber-950/30 border-amber-200/80 dark:border-amber-800/60 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-950/50"
                  }`}
                >
                  <StickyNote className="w-3 h-3 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span className="truncate">{item.listItemNote}</span>
                </button>
              )}
              {isReserved && !isPurchased && (
                <span className="text-[11px] text-amber-600 dark:text-amber-400 font-medium mt-0.5">
                  Prenotato da {item.listItemReservedBy || "qualcuno"}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Bottone Nota */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsNoteModalOpen(true);
              }}
              aria-label={
                item.listItemNote
                  ? `Modifica nota per ${item.listItemName}`
                  : `Aggiungi nota per ${item.listItemName}`
              }
              title={item.listItemNote ? "Modifica nota" : "Aggiungi nota"}
              className={`w-9 h-9 sm:w-8.5 sm:h-8.5 rounded-xl flex items-center justify-center transition-all border active:scale-95 touch-manipulation cursor-pointer ${
                item.listItemNote
                  ? "bg-amber-100/80 border-amber-300 text-amber-800 dark:bg-amber-950/60 dark:border-amber-700 dark:text-amber-300 shadow-2xs"
                  : "bg-zinc-50 border-zinc-200 text-zinc-400 hover:text-amber-600 hover:bg-amber-50 hover:border-amber-200 dark:bg-zinc-800 dark:border-zinc-700 dark:text-zinc-500 dark:hover:text-amber-400"
              }`}
            >
              <StickyNote className={`w-4 h-4 ${item.listItemNote ? "fill-current" : ""}`} />
            </button>

            {/* Bottone "Lo Compro Io" */}
            {!isPurchased && (
              <button
                type="button"
                onClick={handleToggleReserved}
                disabled={
                  isDeleting ||
                  (isReserved && item.listItemReservedBy !== currentMemberName)
                }
                aria-label={`Prenota ${item.listItemName}`}
                aria-pressed={isReserved}
                className={`w-9 h-9 sm:w-8.5 sm:h-8.5 rounded-xl flex items-center justify-center transition-all border active:scale-95 touch-manipulation cursor-pointer ${
                  isReserved
                    ? item.listItemReservedBy === currentMemberName
                      ? "bg-amber-100 border-amber-200 text-amber-700 dark:bg-amber-900/40 dark:border-amber-800 dark:text-amber-400"
                      : "bg-zinc-100 border-zinc-200 text-zinc-400 cursor-not-allowed dark:bg-zinc-800 dark:border-zinc-700"
                    : "bg-zinc-50 border-zinc-200 text-zinc-400 hover:text-amber-600 hover:bg-amber-50 hover:border-amber-200 dark:bg-zinc-800 dark:border-zinc-700 dark:text-zinc-500 dark:hover:text-amber-400"
                }`}
                title="Lo compro io"
              >
                <Hand className={`w-4 h-4 ${isReserved ? "fill-current" : ""}`} />
              </button>
            )}

            {/* Bottone Elimina su Desktop (visibile >= md) */}
            <button
              type="button"
              onClick={handleDeleteClick}
              disabled={isDeleting}
              aria-label={`Elimina ${item.listItemName} dalla lista della spesa`}
              className="hidden md:flex w-8.5 h-8.5 rounded-xl items-center justify-center transition-colors border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-400 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 dark:hover:text-rose-400 dark:hover:bg-rose-950/30 dark:hover:border-rose-800/60 cursor-pointer disabled:opacity-50"
              title="Elimina dalla lista della spesa"
            >
              {isDeleting ? (
                <Loader2 className="w-4 h-4 animate-spin text-rose-500" />
              ) : (
                <Trash2 className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {/* Colonna 2 (Mobile): Pulsante reale Elimina nel track Scroll Snap (hit-testing 100% nativo iOS) */}
        <div
          style={{ scrollSnapAlign: "end" }}
          className="md:hidden pl-1.5 flex items-stretch"
        >
          <button
            type="button"
            onClick={handleDeleteClick}
            disabled={isDeleting}
            aria-label={`Elimina ${item.listItemName} dalla lista della spesa`}
            className="w-full h-full min-h-[60px] rounded-2xl bg-rose-600 active:bg-rose-700 text-white flex flex-col items-center justify-center gap-0.5 transition-colors touch-manipulation cursor-pointer select-none"
          >
            {isDeleting ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <>
                <Trash2 className="w-5 h-5 stroke-[2.2]" />
                <span className="text-[11px] font-bold">Elimina</span>
              </>
            )}
          </button>
        </div>

        {/* Colonna 3 (Mobile): Zona Swipe Profondo stile iOS Mail/Promemoria */}
        <div
          ref={deepZoneRef}
          style={{ scrollSnapAlign: "end" }}
          aria-hidden="true"
          className={`md:hidden ml-1 rounded-2xl flex items-center justify-start pl-5 gap-2 text-white font-bold text-xs transition-colors select-none ${
            isDeepArmed ? "bg-rose-700" : "bg-rose-600"
          }`}
        >
          <Trash2 className={`w-5 h-5 transition-transform ${isDeepArmed ? "scale-125" : "scale-100"}`} />
          <span>{isDeepArmed ? "Rilascia per eliminare" : "Continua per eliminare"}</span>
        </div>
      </div>

      <ShoppingListItemNoteModal
        isOpen={isNoteModalOpen}
        onClose={() => setIsNoteModalOpen(false)}
        itemName={item.listItemName}
        initialNote={item.listItemNote || ""}
        onSaveNote={handleSaveNote}
        onDeleteNote={handleDeleteNote}
      />
    </li>
  );
});
