"use client";

import React, { useId, useState } from "react";
import { X, Trash2, Save, Snowflake, AlertTriangle } from "lucide-react";
import type { Product } from "@/types/firestore/productType";
import { updateProduct, deleteProduct, freezeProduct, unfreezeProduct } from "@/lib/firestore/products";
import { Timestamp } from "firebase/firestore";
import { FreezeProductPopup } from "./FreezeProductPopup";
import { getFoodIcon, ITEM_EMOJI_GROUPS } from "@/lib/utils/foodIcons";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { QuantityInput, OptionalNumericInput } from "@/components/ui/QuantityInput";

interface ProductEditPopupProps {
  isOpen: boolean;
  onClose: () => void;
  product: Product | null;
  onProductUpdated?: () => void;
  pantryCategories?: string[];
}

export function ProductEditPopup({ isOpen, onClose, product, onProductUpdated, pantryCategories = [] }: ProductEditPopupProps) {
  if (!isOpen || !product) return null;

  return (
    <ProductEditPopupContent
      key={product.productId ?? product.productName}
      product={product}
      onClose={onClose}
      onProductUpdated={onProductUpdated}
      pantryCategories={pantryCategories}
    />
  );
}

function toDateObj(val: unknown): Date | null {
  if (!val) return null;
  if (val instanceof Date) return val;
  if (typeof val === "object" && "toDate" in val && typeof (val as { toDate?: () => Date }).toDate === "function") {
    return (val as { toDate: () => Date }).toDate();
  }
  const d = new Date(val as string | number);
  return Number.isNaN(d.getTime()) ? null : d;
}

function ProductEditPopupContent({
  product,
  onClose,
  onProductUpdated,
  pantryCategories,
}: {
  product: Product;
  onClose: () => void;
  onProductUpdated?: () => void;
  pantryCategories: string[];
}) {
  const titleId = useId();
  const nameId = useId();
  const categoryId = useId();
  const shelfLifeId = useId();
  const expiryId = useId();
  const co2Id = useId();

  const initialExpiryDate = (() => {
    const date = toDateObj(product.expiryDateProduct);
    if (!date) return "";
    return date.toISOString().split("T")[0];
  })();

  const [name, setName] = useState(product.productName);
  const [icon, setIcon] = useState(product.productIcon || "");
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [quantity, setQuantity] = useState(product.productQuantity ?? 0);
  const [expiryDate, setExpiryDate] = useState(initialExpiryDate);
  const [category, setCategory] = useState(product.productCategory || "");
  const [shelfLifeDays, setShelfLifeDays] = useState<number | "">(product.shelfLifeDays ?? "");
  const [carbonFootprint, setCarbonFootprint] = useState<number | "">(product.carbonFootprint ?? "");
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [openedAt, setOpenedAt] = useState<Timestamp | null>(product.productOpenedAt || null);
  const [openedExpiryAt, setOpenedExpiryAt] = useState<Timestamp | null>(product.productOpenedExpiryAt || null);
  const [isFrozen, setIsFrozen] = useState(Boolean(product.isFrozen));
  const [frozenAt, setFrozenAt] = useState<Timestamp | null>(product.productFrozenAt || null);
  const [frozenExpiryAt, setFrozenExpiryAt] = useState<Timestamp | null>(product.productFrozenExpiryAt || null);
  const [showFreezePopup, setShowFreezePopup] = useState(false);

  const isFrozenExpired = (() => {
    const d = toDateObj(frozenExpiryAt);
    if (!d) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const copy = new Date(d);
    copy.setHours(0, 0, 0, 0);
    return copy.getTime() < today.getTime();
  })();

  const handleConfirmFreeze = async (months: number, customDate?: Date) => {
    if (!product.productId) return;
    await freezeProduct(product.productId, months, customDate);
    setIsFrozen(true);
    const now = new Date();
    const expiry = customDate || new Date(now.getFullYear(), now.getMonth() + months, now.getDate());
    setFrozenAt(Timestamp.fromDate(now));
    setFrozenExpiryAt(Timestamp.fromDate(expiry));
    onProductUpdated?.();
  };

  const handleConfirmUnfreeze = async (mode: "consume_soon" | "restore_original", hours: number) => {
    if (!product.productId) return;
    await unfreezeProduct(product.productId, mode, hours);
    setIsFrozen(false);
    setFrozenAt(null);
    setFrozenExpiryAt(null);
    if (mode === "consume_soon") {
      const now = new Date();
      const expiry = new Date(now.getTime() + hours * 60 * 60 * 1000);
      setOpenedAt(Timestamp.fromDate(now));
      setOpenedExpiryAt(Timestamp.fromDate(expiry));
    }
    onProductUpdated?.();
  };

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!product.productId) return;
    setIsSaving(true);
    try {
      let newExpiry: Timestamp | null = null;
      if (expiryDate && quantity > 0) {
        newExpiry = Timestamp.fromDate(new Date(expiryDate));
      }

      await updateProduct(product.productId, {
        productName: name.trim() || product.productName,
        productIcon: icon ? icon.trim() : null,
        productQuantity: quantity,
        productCategory: category || "",
        shelfLifeDays: shelfLifeDays === "" ? null : Number(shelfLifeDays),
        carbonFootprint: carbonFootprint === "" ? null : Number(carbonFootprint),
        expiryDateProduct: newExpiry,
      });
      onProductUpdated?.();
      onClose();
    } catch (error) {
      console.error("Errore durante il salvataggio:", error);
      alert("Errore durante il salvataggio del prodotto");
    } finally {
      setIsSaving(false);
    }
  };

  // Funzione per aprire il prodotto e calcolare la scadenza da aperto
  const handleOpenProduct = async () => {
    if (!product.productId) return;
    setIsSaving(true);
    try {
      const opened = new Date();
      const shelfLife = shelfLifeDays === "" ? 0 : Number(shelfLifeDays);
      const expiry = new Date();
      expiry.setDate(opened.getDate() + shelfLife);

      const openedTimestamp = Timestamp.fromDate(opened);
      const expiryTimestamp = Timestamp.fromDate(expiry);

      await updateProduct(product.productId, {
        productOpenedAt: openedTimestamp,
        productOpenedExpiryAt: expiryTimestamp,
      });

      setOpenedAt(openedTimestamp);
      setOpenedExpiryAt(expiryTimestamp);
      onProductUpdated?.();
    } catch (error) {
      console.error("Errore durante l'apertura del prodotto:", error);
      alert("Errore durante l'apertura del prodotto");
    } finally {
      setIsSaving(false);
    }
  };

  // Funzione per annullare l'apertura del prodotto
  const handleResetOpened = async () => {
    if (!product.productId) return;
    setIsSaving(true);
    try {
      await updateProduct(product.productId, {
        productOpenedAt: null,
        productOpenedExpiryAt: null,
      });

      setOpenedAt(null);
      setOpenedExpiryAt(null);
      onProductUpdated?.();
    } catch (error) {
      console.error("Errore durante l'annullamento dell'apertura:", error);
      alert("Errore durante l'annullamento dell'apertura");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!product.productId) return;
    const confirm = window.confirm("Sei sicuro di voler eliminare questo prodotto?");
    if (!confirm) return;

    setIsDeleting(true);
    try {
      await deleteProduct(product.productId);
      onProductUpdated?.();
      onClose();
    } catch (error) {
      console.error("Errore durante l'eliminazione:", error);
      alert("Errore durante l'eliminazione del prodotto");
    } finally {
      setIsDeleting(false);
    }
  };

  const effectiveFrozen = quantity > 0 && isFrozen;
  const effectiveOpened = quantity > 0 && !effectiveFrozen && Boolean(openedAt);

  return (
    <>
      <ModalDialog isOpen={true} onClose={onClose} labelledBy={titleId} maxWidthClass="sm:max-w-md">
        <form onSubmit={handleSave} className="flex flex-col max-h-[90dvh] overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3.5 sm:p-4 border-b border-zinc-200 dark:border-zinc-800 shrink-0">
            <h2 id={titleId} className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
              Modifica Prodotto
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Chiudi"
              className="p-2 text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Body */}
          <div className="p-4 space-y-4 overflow-y-auto flex-1 overscroll-contain">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label htmlFor={nameId} className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Nome &amp; Icona
                </label>
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                      className="w-11 h-11 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-xl shrink-0 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors shadow-xs cursor-pointer"
                      title="Seleziona icona/emoji per questo prodotto"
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
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full h-11 px-3.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 text-zinc-900 dark:text-zinc-100"
                  />
                </div>
              </div>

              <div>
                <label htmlFor={categoryId} className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Categoria
                </label>
                <select
                  id={categoryId}
                  name="productCategory"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full h-11 px-3 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 text-zinc-900 dark:text-zinc-100"
                >
                  <option value="" disabled>Seleziona...</option>
                  {pantryCategories.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Quantità con stepper e senza zero iniziale */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <QuantityInput
                label="Quantità"
                value={quantity}
                onChange={setQuantity}
                min={0}
                withStepper={true}
              />

              <div>
                <label htmlFor={shelfLifeId} className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Durata da aperto (giorni)
                </label>
                <OptionalNumericInput
                  id={shelfLifeId}
                  name="shelfLifeDays"
                  value={shelfLifeDays}
                  onChange={setShelfLifeDays}
                  min={0}
                  max={365}
                  placeholder="es. 3"
                />
              </div>
            </div>

            {quantity === 0 && (isFrozen || openedAt || expiryDate) && (
              <div className="p-3 rounded-xl bg-zinc-100 dark:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-600 dark:text-zinc-300">
                Salvando a quantità <strong>0</strong>, il prodotto verrà segnato come <strong>Terminato</strong> e verranno azzerati automaticamente scadenza, stato aperto e stato freezer.
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor={expiryId} className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Scadenza
                </label>
                <input
                  id={expiryId}
                  name="expiryDate"
                  type="date"
                  value={quantity > 0 ? expiryDate : ""}
                  disabled={quantity <= 0}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  className="w-full h-11 px-3 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 text-zinc-900 dark:text-zinc-100 disabled:opacity-50"
                />
              </div>
              <div>
                <label htmlFor={co2Id} className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                  CO₂ (grammi)
                </label>
                <OptionalNumericInput
                  id={co2Id}
                  name="carbonFootprint"
                  value={carbonFootprint}
                  onChange={setCarbonFootprint}
                  min={0}
                  max={100000}
                  placeholder="es. 500"
                />
              </div>
            </div>

            {/* Stato Conservazione Freezer (solo se quantità > 0) */}
            {quantity > 0 && (
              <div className="border-t border-zinc-100 dark:border-zinc-800 pt-4">
                {effectiveFrozen ? (
                  <div
                    className={`flex items-center justify-between gap-3 p-3 rounded-2xl border ${
                      isFrozenExpired
                        ? "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/50"
                        : "bg-cyan-50 dark:bg-cyan-950/20 border-cyan-100 dark:border-cyan-900/30"
                    }`}
                  >
                    <div className="text-sm min-w-0">
                      <div className="flex items-center gap-1.5">
                        {isFrozenExpired ? (
                          <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                        ) : (
                          <Snowflake className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
                        )}
                        <p
                          className={`font-semibold ${
                            isFrozenExpired
                              ? "text-rose-800 dark:text-rose-300"
                              : "text-cyan-800 dark:text-cyan-300"
                          }`}
                        >
                          {isFrozenExpired ? "Scaduto nel Freezer" : "Nel Freezer"}
                        </p>
                      </div>
                      {frozenAt && (
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                          Congelato il:{" "}
                          {toDateObj(frozenAt)?.toLocaleDateString("it-IT", {
                            day: "2-digit",
                            month: "long",
                            year: "numeric",
                          })}
                        </p>
                      )}
                      {frozenExpiryAt && (
                        <p
                          className={`text-xs font-medium ${
                            isFrozenExpired
                              ? "text-rose-700 dark:text-rose-400"
                              : "text-cyan-700 dark:text-cyan-400"
                          }`}
                        >
                          {isFrozenExpired ? "Scaduto il: " : "Scadenza freezer: "}
                          {toDateObj(frozenExpiryAt)?.toLocaleDateString("it-IT", {
                            day: "2-digit",
                            month: "long",
                            year: "numeric",
                          })}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowFreezePopup(true)}
                      disabled={isSaving}
                      className="px-3 py-2 text-xs font-semibold text-amber-700 hover:text-amber-800 dark:text-amber-400 border border-amber-200 dark:border-amber-900/40 rounded-xl bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100 transition-colors shrink-0 touch-manipulation cursor-pointer"
                    >
                      Scongela
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3 p-3 bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-700/50 rounded-2xl">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Snowflake className="w-4 h-4 text-zinc-400 dark:text-zinc-500" />
                        <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">Non congelato</p>
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                        Estendi la conservazione congelando nel freezer
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowFreezePopup(true)}
                      disabled={isSaving}
                      className="px-3.5 py-2 text-xs font-semibold text-cyan-700 dark:text-cyan-300 border border-cyan-200 dark:border-cyan-800 bg-cyan-50 dark:bg-cyan-950/40 hover:bg-cyan-100 rounded-xl transition-colors shrink-0 disabled:opacity-50 touch-manipulation cursor-pointer"
                    >
                      Congela
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Stato Apertura (solo se quantità > 0 e non congelato) */}
            {quantity > 0 && !effectiveFrozen && (
              <div className="border-t border-zinc-100 dark:border-zinc-800 pt-4">
                {effectiveOpened && openedAt ? (
                  <div className="flex items-center justify-between gap-3 p-3 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/30 rounded-2xl">
                    <div className="text-sm min-w-0">
                      <p className="font-semibold text-emerald-800 dark:text-emerald-400">Prodotto Aperto</p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Aperto il:{" "}
                        {toDateObj(openedAt)?.toLocaleDateString("it-IT", {
                          day: "2-digit",
                          month: "long",
                          year: "numeric",
                        })}
                      </p>
                      {openedExpiryAt && (
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          Scadenza calcolata:{" "}
                          {toDateObj(openedExpiryAt)?.toLocaleDateString("it-IT", {
                            day: "2-digit",
                            month: "long",
                            year: "numeric",
                          })}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={handleResetOpened}
                      disabled={isSaving}
                      className="px-3 py-2 text-xs font-semibold text-rose-600 hover:text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-900/30 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-colors shrink-0 touch-manipulation cursor-pointer"
                    >
                      Annulla
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3 p-3 bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-700/50 rounded-2xl">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">Non ancora aperto</p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {shelfLifeDays
                          ? `Una volta aperto scadrà dopo ${shelfLifeDays} giorni`
                          : "Imposta una durata da aperto per tracciare l'apertura"}
                      </p>
                    </div>
                    {shelfLifeDays !== "" && Number(shelfLifeDays) > 0 && (
                      <button
                        type="button"
                        onClick={handleOpenProduct}
                        disabled={isSaving}
                        className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors shadow-xs disabled:opacity-50 shrink-0 touch-manipulation cursor-pointer"
                      >
                        Apri
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 flex gap-3 shrink-0 bg-white dark:bg-zinc-900">
            <button
              type="button"
              onClick={handleDelete}
              disabled={isDeleting || isSaving}
              className="flex-1 min-h-[46px] flex items-center justify-center gap-2 px-4 py-2.5 text-rose-600 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/30 dark:hover:bg-rose-900/40 dark:text-rose-400 rounded-2xl transition-colors font-semibold text-sm disabled:opacity-50 touch-manipulation cursor-pointer"
            >
              <Trash2 className="w-4.5 h-4.5" />
              <span>Elimina</span>
            </button>
            <button
              type="submit"
              disabled={isSaving || isDeleting}
              className="flex-[2] min-h-[46px] flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl transition-colors font-semibold text-sm disabled:opacity-50 shadow-sm touch-manipulation cursor-pointer"
            >
              <Save className="w-4.5 h-4.5" />
              <span>{isSaving ? "Salvataggio..." : "Salva Modifiche"}</span>
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Popup Congelamento / Scongelamento */}
      <FreezeProductPopup
        isOpen={showFreezePopup}
        onClose={() => setShowFreezePopup(false)}
        product={{
          ...product,
          isFrozen,
          productFrozenAt: frozenAt,
          productFrozenExpiryAt: frozenExpiryAt,
        }}
        onConfirmFreeze={handleConfirmFreeze}
        onConfirmUnfreeze={handleConfirmUnfreeze}
      />
    </>
  );
}
