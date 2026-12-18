"use client";

import React, { useId, useState } from "react";
import { X, Plus, Save, SkipForward, Sparkles, Snowflake } from "lucide-react";
import { addProduct } from "@/lib/firestore/products";
import { addProductToShoppingList } from "@/lib/firestore/shoppingList";
import { Timestamp } from "firebase/firestore";
import type { Product } from "@/types/firestore/productType";
import type { DetectedProductItem } from "@/lib/genkit/types";
import { getFoodIcon, ITEM_EMOJI_GROUPS } from "@/lib/utils/foodIcons";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { QuantityInput, OptionalNumericInput } from "@/components/ui/QuantityInput";

interface ProductAddPopupProps {
  isOpen: boolean;
  onClose: () => void;
  pantryId: string;
  onProductAdded?: () => void;
  pantryCategories?: string[];
  addToShoppingListByDefault?: boolean;
  isShoppingListMode?: boolean;
  initialName?: string;
  initialCategory?: string;
  initialQuantity?: number;
  initialExpiryDate?: string;
  initialShelfLifeDays?: number | null;
  initialCarbonFootprint?: number | null;
  // Supporto alla modalità coda Smart Vision:
  productQueue?: DetectedProductItem[];
  onQueueFinished?: () => void;
}

export function ProductAddPopup({
  isOpen,
  onClose,
  pantryId,
  onProductAdded,
  pantryCategories = [],
  addToShoppingListByDefault = false,
  isShoppingListMode = false,
  initialName = "",
  initialCategory = "",
  initialQuantity = 1,
  initialExpiryDate = "",
  initialShelfLifeDays = null,
  initialCarbonFootprint = null,
  productQueue = [],
  onQueueFinished,
}: ProductAddPopupProps) {
  if (!isOpen || !pantryId) return null;

  return (
    <ProductAddPopupContent
      pantryId={pantryId}
      onClose={onClose}
      onProductAdded={onProductAdded}
      pantryCategories={pantryCategories}
      addToShoppingListByDefault={addToShoppingListByDefault}
      isShoppingListMode={isShoppingListMode}
      initialName={initialName}
      initialCategory={initialCategory}
      initialQuantity={initialQuantity}
      initialExpiryDate={initialExpiryDate}
      initialShelfLifeDays={initialShelfLifeDays}
      initialCarbonFootprint={initialCarbonFootprint}
      productQueue={productQueue}
      onQueueFinished={onQueueFinished}
    />
  );
}

function ProductAddPopupContent({
  pantryId,
  onClose,
  onProductAdded,
  pantryCategories,
  addToShoppingListByDefault,
  isShoppingListMode,
  initialName = "",
  initialCategory = "",
  initialQuantity = 1,
  initialExpiryDate = "",
  initialShelfLifeDays = null,
  initialCarbonFootprint = null,
  productQueue = [],
  onQueueFinished,
}: {
  pantryId: string;
  onClose: () => void;
  onProductAdded?: () => void;
  pantryCategories: string[];
  addToShoppingListByDefault: boolean;
  isShoppingListMode: boolean;
  initialName: string;
  initialCategory?: string;
  initialQuantity?: number;
  initialExpiryDate?: string;
  initialShelfLifeDays?: number | null;
  initialCarbonFootprint: number | null;
  productQueue?: DetectedProductItem[];
  onQueueFinished?: () => void;
}) {
  const titleId = useId();
  const nameId = useId();
  const categoryId = useId();
  const expiryId = useId();
  const shelfLifeId = useId();

  const isQueueMode = productQueue && productQueue.length > 0;
  const [queueIndex, setQueueIndex] = useState(0);

  const activeItem = isQueueMode ? productQueue[queueIndex] : null;

  const [name, setName] = useState(activeItem ? activeItem.name : initialName || "");
  const [icon, setIcon] = useState("");
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [quantity, setQuantity] = useState(activeItem ? activeItem.quantity : initialQuantity || 1);
  const [expiryDate, setExpiryDate] = useState(activeItem ? activeItem.expiryDate || "" : initialExpiryDate || "");
  const [category, setCategory] = useState(activeItem ? activeItem.category : initialCategory || "");
  const [shelfLifeDays, setShelfLifeDays] = useState<number | "">(
    activeItem && activeItem.shelfLifeDays !== null && activeItem.shelfLifeDays !== undefined
      ? activeItem.shelfLifeDays
      : initialShelfLifeDays !== null && initialShelfLifeDays !== undefined
      ? initialShelfLifeDays
      : ""
  );
  const [isFrozen, setIsFrozen] = useState(false);
  const [frozenMonths, setFrozenMonths] = useState(3);
  const [isSaving, setIsSaving] = useState(false);

  const advanceQueueOrClose = () => {
    setIsFrozen(false);
    setFrozenMonths(3);
    setIcon("");
    setShowEmojiPicker(false);
    if (isQueueMode && queueIndex + 1 < productQueue.length) {
      const nextIdx = queueIndex + 1;
      const nextItem = productQueue[nextIdx];
      setQueueIndex(nextIdx);
      if (nextItem) {
        setName(nextItem.name);
        setIcon("");
        setCategory(nextItem.category);
        setQuantity(nextItem.quantity || 1);
        setExpiryDate(nextItem.expiryDate || "");
        setShelfLifeDays(
          nextItem.shelfLifeDays !== null && nextItem.shelfLifeDays !== undefined
            ? nextItem.shelfLifeDays
            : ""
        );
      }
    } else {
      if (onQueueFinished) {
        onQueueFinished();
      } else {
        onClose();
      }
    }
  };

  const handleSkip = () => {
    advanceQueueOrClose();
  };

  const handleSave = async () => {
    if (!name.trim()) {
      alert("Inserisci il nome del prodotto");
      return;
    }

    setIsSaving(true);
    try {
      let expiryTimestamp: Timestamp | null = null;
      if (expiryDate) {
        expiryTimestamp = Timestamp.fromDate(new Date(expiryDate));
      }

      let frozenFields: Partial<Product> = {};
      if (isFrozen && !isShoppingListMode) {
        const now = new Date();
        const fExpiry = new Date(now);
        fExpiry.setMonth(fExpiry.getMonth() + frozenMonths);
        frozenFields = {
          isFrozen: true,
          productFrozenAt: Timestamp.fromDate(now),
          productFrozenExpiryAt: Timestamp.fromDate(fExpiry),
          frozenMonthsDuration: frozenMonths,
          originalExpiryDateBeforeFreeze: expiryTimestamp,
        };
      }

      const newProduct: Omit<Product, "productId" | "productCreatedAt" | "productUpdatedAt"> = {
        productName: name.trim(),
        productIcon: icon ? icon.trim() : getFoodIcon(name.trim(), category),
        productQuantity: isShoppingListMode ? 0 : quantity,
        ...(category ? { productCategory: category } : {}),
        shelfLifeDays: shelfLifeDays === "" ? null : Number(shelfLifeDays),
        expiryDateProduct: expiryTimestamp,
        productPantryId: pantryId,
        addToShoppingList: false,
        productOpenedAt: null,
        productOpenedExpiryAt: null,
        carbonFootprint: initialCarbonFootprint,
        ...frozenFields,
      };

      const newProductId = await addProduct(newProduct);

      if (addToShoppingListByDefault) {
        const productForList = { ...newProduct, productId: newProductId } as Product;
        await addProductToShoppingList(productForList);
      }

      onProductAdded?.();
      advanceQueueOrClose();
    } catch (error) {
      console.error("Errore salvataggio prodotto:", error);
      alert("Errore durante il salvataggio del prodotto");
    } finally {
      setIsSaving(false);
    }
  };

  const isLastQueueItem = !isQueueMode || queueIndex + 1 === productQueue.length;

  return (
    <ModalDialog isOpen={true} onClose={onClose} labelledBy={titleId} maxWidthClass="sm:max-w-md">
      <div className="flex flex-col max-h-[90dvh] p-5 sm:p-6 overflow-hidden">
        {/* Header con eventuale badge coda */}
        <div className="flex items-center justify-between pb-3 border-b border-zinc-100 dark:border-zinc-800 shrink-0">
          <div>
            <h2 id={titleId} className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
              {isShoppingListMode ? "Aggiungi alla Lista" : "Nuovo Prodotto"}
            </h2>
            {isQueueMode && (
              <div className="flex items-center gap-1.5 mt-1">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                  <Sparkles className="w-3 h-3" />
                  <span>Prodotto {queueIndex + 1} di {productQueue.length} (Smart Vision)</span>
                </span>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi"
            className="p-2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Campi Form */}
        <div className="space-y-4 pt-4 overflow-y-auto flex-1 overscroll-contain">
          {/* Nome & Icona */}
          <div>
            <label htmlFor={nameId} className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
              Nome Prodotto &amp; Icona *
            </label>
            <div className="flex items-center gap-2">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                  className="w-11 h-11 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-xl shrink-0 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors shadow-xs cursor-pointer"
                  title="Scegli icona/emoji per questo prodotto"
                >
                  {icon || getFoodIcon(name, category)}
                </button>

                {showEmojiPicker && (
                  <div className="absolute top-12 left-0 z-50 p-2.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-2xl shadow-xl w-72 max-h-60 overflow-y-auto">
                    {ITEM_EMOJI_GROUPS.map((group) => (
                      <div key={group.id} className="mb-2.5 last:mb-1">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 px-1 mb-1">
                          {group.title}
                        </div>
                        <div className="grid grid-cols-6 gap-1">
                          {group.emojis.map((emoji) => (
                            <button
                              key={`${group.id}-${emoji}`}
                              type="button"
                              onClick={() => {
                                setIcon(emoji);
                                setShowEmojiPicker(false);
                              }}
                              className="w-9 h-9 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-lg transition-transform active:scale-90"
                            >
                              {emoji}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setIcon("");
                        setShowEmojiPicker(false);
                      }}
                      className="w-full mt-2 py-1 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 text-center border-t border-zinc-100 dark:border-zinc-800 pt-1.5 cursor-pointer"
                    >
                      Ripristina automatica
                    </button>
                  </div>
                )}
              </div>

              <input
                id={nameId}
                name="productName"
                type="text"
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Es. Latte Intero, Mele, Pasta..."
                className="flex-1 h-11 px-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-base focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {/* Categoria & Quantità */}
          <div className={`grid gap-3 ${isShoppingListMode ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2"}`}>
            <div>
              <label htmlFor={categoryId} className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                Categoria
              </label>
              <select
                id={categoryId}
                name="productCategory"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-base focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="">Seleziona...</option>
                {pantryCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            {!isShoppingListMode && (
              <QuantityInput
                label="Quantità"
                value={quantity}
                onChange={setQuantity}
                min={1}
                withStepper={true}
              />
            )}
          </div>

          {/* Data di Scadenza */}
          {!isShoppingListMode && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor={expiryId} className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Data di Scadenza
                </label>
                {activeItem?.expiryDate && (
                  <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">
                    Rilevata da etichetta OCR
                  </span>
                )}
              </div>
              <input
                id={expiryId}
                name="expiryDate"
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full h-11 px-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-base focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          )}

          {/* Durata post-apertura / Shelf-life stima */}
          {!isShoppingListMode && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor={shelfLifeId} className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Durata stimata (giorni)
                </label>
                {activeItem?.shelfLifeDays && !activeItem.expiryDate && (
                  <span className="text-[10px] text-blue-600 dark:text-blue-400 font-medium">
                    Stima IA per prodotto fresco
                  </span>
                )}
              </div>
              <OptionalNumericInput
                id={shelfLifeId}
                name="shelfLifeDays"
                min={1}
                max={365}
                placeholder="Es. 4 giorni dopo l'apertura"
                value={shelfLifeDays}
                onChange={setShelfLifeDays}
              />
            </div>
          )}

          {/* Opzione Conservazione nel Freezer */}
          {!isShoppingListMode && (
            <div className="p-3 rounded-2xl border border-cyan-200/60 dark:border-cyan-900/40 bg-cyan-50/40 dark:bg-cyan-950/20">
              <label className="flex items-center justify-between cursor-pointer">
                <div className="flex items-center gap-2">
                  <Snowflake className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
                  <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    Conserva subito nel freezer
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={isFrozen}
                  onChange={(e) => setIsFrozen(e.target.checked)}
                  className="w-4 h-4 text-cyan-600 rounded-sm focus:ring-cyan-500 accent-cyan-600"
                />
              </label>

              {isFrozen && (
                <div className="mt-2.5 pt-2 border-t border-cyan-200/40 dark:border-cyan-900/40 flex items-center justify-between">
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Durata nel freezer:</span>
                  <div className="flex gap-1.5">
                    {[1, 3, 6, 12].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setFrozenMonths(m)}
                        className={`px-2 py-0.5 rounded-lg text-xs font-medium transition-colors ${
                          frozenMonths === m
                            ? "bg-cyan-600 text-white shadow-xs"
                            : "bg-white dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100"
                        }`}
                      >
                        +{m}m
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer con Azioni */}
        <div className="flex items-center justify-between gap-3 pt-4 mt-3 border-t border-zinc-100 dark:border-zinc-800 shrink-0">
          {isQueueMode && !isLastQueueItem ? (
            <button
              type="button"
              onClick={handleSkip}
              disabled={isSaving}
              className="px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <SkipForward className="w-3.5 h-3.5" />
              <span>Salta questo</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200 text-xs font-semibold transition-colors"
            >
              Annulla
            </button>
          )}

          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving || !name.trim()}
            className="flex-1 min-h-[46px] px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-2xl font-bold text-sm flex items-center justify-center gap-1.5 shadow-sm transition-all touch-manipulation cursor-pointer"
          >
            {isSaving ? (
              <span>Salvataggio...</span>
            ) : isQueueMode && !isLastQueueItem ? (
              <>
                <Plus className="w-4 h-4" />
                <span>Salva e Continua</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>{isShoppingListMode ? "Aggiungi alla Lista" : "Salva Prodotto"}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
