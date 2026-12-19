"use client";

import React, { useEffect, useRef, useState } from "react";
import { ShoppingCart, Minus, Plus, Clock, PackageOpen, Snowflake, AlertCircle } from "lucide-react";
import type { Product } from "@/types/firestore/productType";
import { updateProduct } from "@/lib/firestore/products";
import { addProductToShoppingList, removeProductFromShoppingList } from "@/lib/firestore/shoppingList";
import { Timestamp } from "firebase/firestore";
import { getEffectiveExpiryDate } from "@/lib/firestore/pantries";
import { enqueueOfflineMutation } from "@/lib/offline/indexedDb";
import { getFoodIcon } from "@/lib/utils/foodIcons";
import { FoodIcon } from "@/components/ui/FoodIcon";
import { usePantryData } from "@/context/PantryDataContext";

interface ProductListItemProps {
  product: Product;
  index?: number;
  onSelectProduct: (product: Product) => void;
  isWasteTelemetryEnabled?: boolean;
  onRequestDecrease?: (product: Product) => void;
  onRequestFreeze?: (product: Product) => void;
}

const QTY_DEBOUNCE_MS = 350;

export const ProductListItem = React.memo(function ProductListItem({
  product,
  index = 0,
  onSelectProduct,
  isWasteTelemetryEnabled = true,
  onRequestDecrease,
  onRequestFreeze,
}: ProductListItemProps) {
  const { patchProductLocally } = usePantryData();

  const [isShoppingListUpdating, setIsShoppingListUpdating] = useState(false);
  const [isOpening, setIsOpening] = useState(false);

  // Debounce per tap rapidi sui pulsanti +/- senza mai bloccare la UI
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingQtyRef = useRef<number | null>(null);
  const productRef = useRef(product);

  useEffect(() => {
    productRef.current = product;
  }, [product]);

  const commitQuantityToBackend = (targetQty: number) => {
    const current = productRef.current;
    if (!current.productId) return;
    const productId = current.productId;
    const pantryId = current.productPantryId || "";

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      enqueueOfflineMutation({
        type: "UPDATE_PRODUCT_QTY",
        pantryId,
        docId: productId,
        payload: { quantity: targetQty },
        createdAt: Date.now(),
      }).catch((err) => console.error("Errore accodamento quantità offline:", err));
    } else {
      updateProduct(productId, { productQuantity: targetQty }).catch((err) =>
        console.error("Errore aggiornamento quantità:", err)
      );
    }
  };

  // Flush immediato se il componente viene smontato mentre un debounce è in attesa
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current !== null) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
        if (pendingQtyRef.current !== null) {
          commitQuantityToBackend(pendingQtyRef.current);
          pendingQtyRef.current = null;
        }
      }
    };
  }, []);

  const quantity = product.productQuantity ?? 0;
  const isOutOfStock = quantity <= 0;
  const inShoppingList = Boolean(product.addToShoppingList);

  // Modifica ottimistica istantanea della quantità con debounce verso Firestore
  const handleUpdateQuantity = (e: React.MouseEvent, delta: number) => {
    e.stopPropagation();
    if (!product.productId) return;

    const baseQty = pendingQtyRef.current ?? quantity;
    const newQuantity = Math.max(0, baseQty + delta);
    if (newQuantity === baseQty) return;

    pendingQtyRef.current = newQuantity;
    // Aggiornamento immediato (pulisce anche stato freezer/aperto/scadenza se scende a 0)
    patchProductLocally(product.productId, { productQuantity: newQuantity });

    if (debounceTimerRef.current !== null) {
      clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      const qtyToCommit = pendingQtyRef.current;
      pendingQtyRef.current = null;
      if (qtyToCommit !== null) {
        commitQuantityToBackend(qtyToCommit);
      }
    }, QTY_DEBOUNCE_MS);
  };

  // Tasto aggiungi/rimuovi dalla lista della spesa (ottimistico)
  const handleToggleShoppingList = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!product.productId || isShoppingListUpdating) return;

    const nextInList = !inShoppingList;
    setIsShoppingListUpdating(true);
    patchProductLocally(product.productId, { addToShoppingList: nextInList });

    try {
      if (nextInList) {
        await addProductToShoppingList(product);
      } else {
        await removeProductFromShoppingList(product);
      }
    } catch (error) {
      console.error("Errore modifica lista della spesa:", error);
      // Rollback in caso di errore reale
      patchProductLocally(product.productId, { addToShoppingList: inShoppingList });
    } finally {
      setIsShoppingListUpdating(false);
    }
  };

  // Segna il prodotto come aperto (ottimistico)
  const handleOpenProduct = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!product.productId || isOpening || isOutOfStock) return;

    setIsOpening(true);
    const openedAt = new Date();
    const shelfLife = product.shelfLifeDays || 0;
    const expiryDate = new Date();
    expiryDate.setDate(openedAt.getDate() + shelfLife);
    const openedAtTimestamp = Timestamp.fromDate(openedAt);
    const expiryDateTimestamp = Timestamp.fromDate(expiryDate);

    patchProductLocally(product.productId, {
      productOpenedAt: openedAtTimestamp,
      productOpenedExpiryAt: expiryDateTimestamp,
    });

    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await enqueueOfflineMutation({
          type: "OPEN_PRODUCT",
          pantryId: product.productPantryId || "",
          docId: product.productId,
          payload: {
            openedAt: openedAt.toISOString(),
            openedExpiryAt: expiryDate.toISOString(),
            shelfLifeDays: shelfLife,
          },
          createdAt: Date.now(),
        });
      } else {
        await updateProduct(product.productId, {
          productOpenedAt: openedAtTimestamp,
          productOpenedExpiryAt: expiryDateTimestamp,
        });
      }
    } catch (error) {
      console.error("Errore durante l'apertura del prodotto:", error);
      patchProductLocally(product.productId, {
        productOpenedAt: product.productOpenedAt ?? null,
        productOpenedExpiryAt: product.productOpenedExpiryAt ?? null,
      });
    } finally {
      setIsOpening(false);
    }
  };

  // Calcolo stato scadenza / congelato / aperto (sempre pulito quando quantity === 0)
  let statusColor = isOutOfStock ? "bg-zinc-300 dark:bg-zinc-700" : "bg-emerald-500";
  let formattedDate = "";
  let diffDays: number | null = null;
  const isOpened = !isOutOfStock && Boolean(product.productOpenedAt);
  const isFrozen = !isOutOfStock && Boolean(product.isFrozen);

  const effectiveExpiryDate = !isOutOfStock ? getEffectiveExpiryDate(product) : null;

  if (effectiveExpiryDate) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const expCopy = new Date(effectiveExpiryDate);
    expCopy.setHours(0, 0, 0, 0);

    const diffTime = expCopy.getTime() - today.getTime();
    diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
      statusColor = "bg-rose-500"; // Scaduto
    } else if (diffDays <= 3) {
      statusColor = "bg-amber-500"; // In scadenza
    }

    formattedDate = expCopy.toLocaleDateString("it-IT", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  }

  const isExpired = !isOutOfStock && diffDays !== null && diffDays < 0;
  const isExpiringSoon = !isOutOfStock && diffDays !== null && diffDays >= 0 && diffDays <= 3;

  const dateLabel = isExpired
    ? isFrozen
      ? "Scaduto nel freezer: "
      : "Scaduto il: "
    : isFrozen
    ? "Freezer fino al: "
    : isOpened
    ? "Entro il: "
    : "Scade: ";

  const foodEmoji = getFoodIcon(product.productName, product.productCategory, product.productIcon);

  // Applica content-visibility solo agli item below-the-fold (Modern Web Guidance performance)
  const containmentStyle: React.CSSProperties | undefined =
    index >= 8
      ? {
          contentVisibility: "auto",
          containIntrinsicBlockSize: "auto 5.25rem",
        }
      : undefined;

  return (
    <div
      onClick={() => onSelectProduct(product)}
      style={containmentStyle}
      className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 p-3 bg-white dark:bg-zinc-900 rounded-2xl shadow-2xs border transition-colors cursor-pointer relative overflow-hidden group ${
        isExpired
          ? "border-rose-200/90 dark:border-rose-900/60 bg-rose-50/20 dark:bg-rose-950/10"
          : isOutOfStock
          ? "border-zinc-200/70 dark:border-zinc-800/70 opacity-80"
          : "border-zinc-200/90 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700"
      }`}
    >
      {/* Blocco sinistro: Icona + Nome + Badge + Scadenza */}
      <div className="flex items-center gap-2.5 flex-1 min-w-0">
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center text-xl shrink-0 select-none shadow-2xs transition-transform group-hover:scale-105 ${
            isOutOfStock
              ? "bg-zinc-100/80 dark:bg-zinc-800/60 grayscale-[30%]"
              : isExpired
              ? "bg-rose-100/70 dark:bg-rose-950/50"
              : "bg-zinc-100 dark:bg-zinc-800"
          }`}
          title={product.productCategory || "Alimento"}
        >
          <FoodIcon icon={foodEmoji} size={26} />
        </div>

        <div className="flex-1 min-w-0 flex flex-col justify-center">
          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
            <h3
              className={`font-semibold text-sm leading-snug line-clamp-2 break-words ${
                isOutOfStock
                  ? "text-zinc-500 dark:text-zinc-400"
                  : "text-zinc-900 dark:text-zinc-100"
              }`}
              title={product.productName}
            >
              {product.productName}
            </h3>

            {isOutOfStock && (
              <span className="text-[10px] font-semibold uppercase tracking-wide bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 px-1.5 py-0.5 rounded-md shrink-0">
                Terminato
              </span>
            )}

            {isExpired && (
              <span className="text-[10px] font-bold uppercase tracking-wide bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-800/60 px-1.5 py-0.5 rounded-md inline-flex items-center gap-0.5 shrink-0">
                <AlertCircle className="w-2.5 h-2.5" />
                Scaduto
              </span>
            )}

            {!isExpired && isFrozen && (
              <span className="text-[10px] font-bold uppercase tracking-wide bg-cyan-100 dark:bg-cyan-900/35 text-cyan-700 dark:text-cyan-300 px-1.5 py-0.5 rounded-md inline-flex items-center gap-0.5 shrink-0">
                <Snowflake className="w-2.5 h-2.5" />
                Freezer
              </span>
            )}

            {!isExpired && !isFrozen && isOpened && (
              <span className="text-[10px] font-bold uppercase tracking-wide bg-emerald-100 dark:bg-emerald-900/35 text-emerald-700 dark:text-emerald-300 px-1.5 py-0.5 rounded-md shrink-0">
                Aperto
              </span>
            )}
          </div>

          {/* Scadenza o Shelf-life (mai mostrata per i prodotti terminati) */}
          {!isOutOfStock && (formattedDate || (!isFrozen && !isOpened && product.shelfLifeDays)) && (
            <div
              className={`flex items-center gap-1 text-xs mt-0.5 truncate ${
                isExpired
                  ? "text-rose-600 dark:text-rose-400 font-semibold"
                  : isExpiringSoon
                  ? "text-amber-600 dark:text-amber-400 font-medium"
                  : "text-zinc-500 dark:text-zinc-400"
              }`}
            >
              {formattedDate ? (
                <>
                  <Clock className="w-3 h-3 shrink-0 opacity-80" />
                  <span className="truncate">
                    {dateLabel}
                    {formattedDate}
                  </span>
                </>
              ) : (
                <span className="truncate">
                  Dopo apertura: {product.shelfLifeDays}{" "}
                  {product.shelfLifeDays === 1 ? "giorno" : "giorni"}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Pallino stato visibile in alto a destra su mobile */}
        <div
          className={`w-2.5 h-2.5 rounded-full ${statusColor} shrink-0 sm:hidden shadow-2xs`}
          title={
            isOutOfStock
              ? "Terminato"
              : isExpired
              ? "Scaduto"
              : isExpiringSoon
              ? "In scadenza"
              : "Fresco"
          }
        />
      </div>

      {/* Blocco azioni: target touch ergonomici su iPhone (>= 34px) */}
      <div className="flex items-center justify-between sm:justify-end gap-1.5 shrink-0 pt-1 sm:pt-0 border-t border-zinc-100 dark:border-zinc-800/80 sm:border-0">
        <div className="flex items-center gap-1.5">
          {/* Tasto Congela / Scongela (Freezer) */}
          {!isOutOfStock && (
            <button
              type="button"
              className={`w-9 h-9 sm:w-8 sm:h-8 rounded-xl flex items-center justify-center transition-all border active:scale-95 touch-manipulation cursor-pointer ${
                isFrozen
                  ? isExpired
                    ? "bg-rose-50 border-rose-200 text-rose-600 hover:bg-rose-100 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-400"
                    : "bg-cyan-100 border-cyan-200 text-cyan-700 hover:bg-cyan-200 dark:bg-cyan-950/40 dark:border-cyan-800 dark:text-cyan-300 dark:hover:bg-cyan-900/50"
                  : "bg-zinc-50 border-zinc-200 text-zinc-400 hover:text-cyan-600 hover:bg-cyan-50 hover:border-cyan-200 dark:bg-zinc-800 dark:border-zinc-700 dark:text-zinc-500 dark:hover:text-cyan-400"
              }`}
              onClick={(e) => {
                e.stopPropagation();
                onRequestFreeze?.(product);
              }}
              aria-label={isFrozen ? `Scongela ${product.productName}` : `Congela ${product.productName}`}
              title={isFrozen ? "Alimento congelato - Clicca per scongelare" : "Conserva nel freezer"}
            >
              <Snowflake className="w-4 h-4" />
            </button>
          )}

          {/* Bottone "Apri" */}
          {product.shelfLifeDays && !isOpened && !isFrozen && !isOutOfStock && (
            <button
              type="button"
              className="w-9 h-9 sm:w-8 sm:h-8 rounded-xl flex items-center justify-center transition-all border bg-zinc-50 border-zinc-200 text-zinc-500 hover:text-emerald-600 hover:bg-emerald-50 hover:border-emerald-200 dark:bg-zinc-800 dark:border-zinc-700 dark:text-zinc-400 dark:hover:text-emerald-400 active:scale-95 touch-manipulation cursor-pointer"
              onClick={handleOpenProduct}
              disabled={isOpening}
              aria-label={`Segna ${product.productName} come aperto`}
              title="Apri prodotto"
            >
              <PackageOpen className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {/* Stepper Quantità Reattivo (ottimistico + debounce, mai bloccato sui tap rapidi) */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex items-center bg-zinc-100 dark:bg-zinc-800 rounded-xl p-0.5 border border-zinc-200/90 dark:border-zinc-700 h-9 sm:h-8.5"
          >
            <button
              type="button"
              className="w-8.5 h-8 sm:w-7.5 sm:h-7.5 rounded-lg flex items-center justify-center hover:bg-white dark:hover:bg-zinc-700 active:scale-90 text-zinc-700 dark:text-zinc-200 transition-all disabled:opacity-35 touch-manipulation cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                if (quantity <= 0) return;
                if (isWasteTelemetryEnabled && onRequestDecrease) {
                  onRequestDecrease(product);
                } else {
                  handleUpdateQuantity(e, -1);
                }
              }}
              disabled={quantity <= 0}
              aria-label={`Riduci quantità di ${product.productName}`}
            >
              <Minus className="w-3.5 h-3.5 stroke-[2.5]" />
            </button>

            <span className="min-w-[26px] px-1 text-center text-sm font-bold tabular-nums text-zinc-900 dark:text-zinc-100 select-none">
              {quantity}
            </span>

            <button
              type="button"
              className="w-8.5 h-8 sm:w-7.5 sm:h-7.5 rounded-lg flex items-center justify-center hover:bg-white dark:hover:bg-zinc-700 active:scale-90 text-zinc-700 dark:text-zinc-200 transition-all touch-manipulation cursor-pointer"
              onClick={(e) => handleUpdateQuantity(e, 1)}
              aria-label={`Aumenta quantità di ${product.productName}`}
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            </button>
          </div>

          {/* Tasto Lista della Spesa */}
          <button
            type="button"
            className={`w-9 h-9 sm:w-8.5 sm:h-8.5 rounded-xl flex items-center justify-center transition-all border active:scale-95 touch-manipulation cursor-pointer ${
              inShoppingList
                ? "bg-emerald-600 border-emerald-600 text-white shadow-xs"
                : "bg-zinc-50 border-zinc-200 text-zinc-400 hover:text-zinc-600 hover:bg-zinc-100 dark:bg-zinc-800 dark:border-zinc-700 dark:text-zinc-500 dark:hover:text-zinc-300 dark:hover:bg-zinc-700"
            }`}
            onClick={handleToggleShoppingList}
            disabled={isShoppingListUpdating}
            aria-label={
              inShoppingList
                ? `Rimuovi ${product.productName} dalla lista della spesa`
                : `Aggiungi ${product.productName} alla lista della spesa`
            }
            title={inShoppingList ? "Rimuovi dalla lista della spesa" : "Aggiungi alla lista della spesa"}
          >
            <ShoppingCart className={`w-4 h-4 ${inShoppingList ? "fill-current" : ""}`} />
          </button>

          {/* Pallino stato su desktop */}
          <div
            className={`hidden sm:block w-2.5 h-2.5 rounded-full ${statusColor} shrink-0 ml-0.5 shadow-2xs`}
            title={`Stato: ${
              isOutOfStock
                ? "Terminato"
                : isExpired
                ? "Scaduto"
                : isExpiringSoon
                ? "In scadenza"
                : "Fresco"
            }`}
          />
        </div>
      </div>
    </div>
  );
});
