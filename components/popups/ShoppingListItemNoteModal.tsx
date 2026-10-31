"use client";

import React, { useState, useEffect } from "react";
import { X, StickyNote, Trash2, Loader2, Check } from "lucide-react";

interface ShoppingListItemNoteModalProps {
  isOpen: boolean;
  onClose: () => void;
  itemName: string;
  initialNote?: string;
  onSaveNote: (note: string) => Promise<void>;
  onDeleteNote?: () => Promise<void>;
}

const MAX_NOTE_LENGTH = 250;

export function ShoppingListItemNoteModal({
  isOpen,
  onClose,
  itemName,
  initialNote = "",
  onSaveNote,
  onDeleteNote,
}: ShoppingListItemNoteModalProps) {
  const [note, setNote] = useState(initialNote);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setNote(initialNote || "");
    }
  }, [isOpen, initialNote]);

  if (!isOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving || isDeleting) return;

    setIsSaving(true);
    try {
      await onSaveNote(note.trim());
      onClose();
    } catch (err) {
      console.error("Errore salvataggio nota:", err);
      alert("Impossibile salvare la nota. Riprova.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (isSaving || isDeleting) return;

    setIsDeleting(true);
    try {
      if (onDeleteNote) {
        await onDeleteNote();
      } else {
        await onSaveNote("");
      }
      onClose();
    } catch (err) {
      console.error("Errore rimozione nota:", err);
      alert("Impossibile eliminare la nota. Riprova.");
    } finally {
      setIsDeleting(false);
    }
  };

  const hasExistingNote = Boolean(initialNote && initialNote.trim().length > 0);
  const remainingChars = MAX_NOTE_LENGTH - note.length;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Intestazione */}
        <div className="flex items-center justify-between p-4 sm:p-5 border-b border-zinc-100 dark:border-zinc-800">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0 border border-amber-200/60 dark:border-amber-800/60">
              <StickyNote className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100 truncate">
                Nota per {itemName}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                Aggiungi dettagli, marche o preferenze d&apos;acquisto
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
            title="Chiudi"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Nota */}
        <form onSubmit={handleSave} className="p-4 sm:p-5 space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="shopping-list-item-note"
              className="text-xs font-semibold text-zinc-700 dark:text-zinc-300"
            >
              Testo della nota
            </label>
            <div className="relative">
              <textarea
                id="shopping-list-item-note"
                value={note}
                onChange={(e) => setNote(e.target.value.slice(0, MAX_NOTE_LENGTH))}
                placeholder="Es. Marca specifica, senza lattosio, confezione maxi, preferibilmente biologico..."
                rows={3}
                autoFocus
                disabled={isSaving || isDeleting}
                className="w-full p-3.5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/50 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500 transition-all resize-none shadow-2xs leading-relaxed"
              />
              <div className="flex justify-end mt-1">
                <span
                  className={`text-[11px] ${
                    remainingChars < 20
                      ? "text-rose-500 font-semibold"
                      : "text-zinc-400 dark:text-zinc-500"
                  }`}
                >
                  {note.length}/{MAX_NOTE_LENGTH}
                </span>
              </div>
            </div>
          </div>

          {/* Azioni del modal */}
          <div className="flex items-center justify-between pt-2 border-t border-zinc-100 dark:border-zinc-800 gap-2">
            <div>
              {hasExistingNote && (
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={isSaving || isDeleting}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isDeleting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  <span>Rimuovi nota</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSaving || isDeleting}
                className="px-3.5 py-2 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-xl transition-colors cursor-pointer"
              >
                Annulla
              </button>
              <button
                type="submit"
                disabled={isSaving || isDeleting}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-semibold rounded-xl shadow-xs transition-all cursor-pointer disabled:opacity-50"
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                )}
                <span>Salva nota</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
