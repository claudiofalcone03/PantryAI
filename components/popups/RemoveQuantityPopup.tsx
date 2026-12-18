"use client";

import React, { useId } from "react";
import { Utensils, Trash2 } from "lucide-react";
import { ModalDialog } from "@/components/ui/ModalDialog";

interface DecreaseQuantityPopupProps {
  isOpen: boolean;
  onClose: (e?: React.MouseEvent) => void;
  productName: string;
  onResolve: (e: React.MouseEvent, resolution: "consumed" | "wasted") => void;
}

export function RemoveQuantityPopup({
  isOpen,
  onClose,
  productName,
  onResolve,
}: DecreaseQuantityPopupProps) {
  const titleId = useId();

  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={() => onClose()}
      labelledBy={titleId}
      maxWidthClass="sm:max-w-sm"
    >
      <div className="p-5 sm:p-6 flex flex-col gap-4 text-center">
        <div>
          <h2 id={titleId} className="text-lg font-bold text-zinc-900 dark:text-zinc-100 mb-1">
            Come hai usato questo prodotto?
          </h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Stai rimuovendo 1 unità di <strong className="text-zinc-800 dark:text-zinc-200">{productName}</strong>.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 mt-1">
          <button
            type="button"
            onClick={(e) => onResolve(e, "consumed")}
            className="w-full min-h-[48px] px-4 py-3 text-sm font-bold bg-emerald-100 text-emerald-800 hover:bg-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60 border border-emerald-200/80 dark:border-emerald-800/60 rounded-2xl transition-all active:scale-98 flex items-center justify-center gap-2.5 touch-manipulation cursor-pointer"
          >
            <Utensils className="w-4.5 h-4.5" />
            <span>Mangiato / Consumato</span>
          </button>

          <button
            type="button"
            onClick={(e) => onResolve(e, "wasted")}
            className="w-full min-h-[48px] px-4 py-3 text-sm font-bold bg-rose-100 text-rose-700 hover:bg-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-900/50 border border-rose-200/80 dark:border-rose-800/60 rounded-2xl transition-all active:scale-98 flex items-center justify-center gap-2.5 touch-manipulation cursor-pointer"
          >
            <Trash2 className="w-4.5 h-4.5" />
            <span>Buttato / Scaduto</span>
          </button>

          <button
            type="button"
            autoFocus
            onClick={(e) => onClose(e)}
            className="w-full min-h-[44px] px-4 py-2.5 mt-1 text-sm font-medium text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800 rounded-2xl transition-colors touch-manipulation cursor-pointer"
          >
            Annulla
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
