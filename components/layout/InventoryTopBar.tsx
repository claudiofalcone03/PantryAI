"use client";

import { ScanBarcode, Plus } from "lucide-react";
import { MobileProfileButton } from "./MobileProfileButton";

interface InventoryTopBarProps {
  pantryName: string;
  totalItemsCount?: number;
  onAddProduct?: () => void;
  onScanClick?: () => void;
}

export function InventoryTopBar({ pantryName, totalItemsCount, onAddProduct, onScanClick }: InventoryTopBarProps) {
  return (
    <header className="flex items-center justify-between px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top,0px))] bg-white/85 dark:bg-zinc-900/85 backdrop-blur-xl border-b border-zinc-200/80 dark:border-zinc-800/80 sticky top-0 z-20">
      <div className="flex-1 min-w-0">
        <h1 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100 truncate">
          {pantryName || "Dispensa"}
        </h1>
        {typeof totalItemsCount === "number" && (
          <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            {totalItemsCount} {totalItemsCount === 1 ? "articolo" : "articoli"}
          </p>
        )}
      </div>
      <div className="flex items-center gap-1.5 ml-3">
        <button
          type="button"
          className="p-2.5 text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 transition-colors rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 active:scale-95 touch-manipulation cursor-pointer"
          title="Scannerizza prodotto"
          aria-label="Scannerizza prodotto"
          onClick={onScanClick}
        >
          <ScanBarcode className="w-5 h-5" />
        </button>
        <button
          type="button"
          className="p-2.5 bg-emerald-600 hover:bg-emerald-700 text-white transition-all rounded-full shadow-xs active:scale-95 touch-manipulation cursor-pointer"
          title="Aggiungi prodotto"
          aria-label="Aggiungi prodotto"
          onClick={onAddProduct}
        >
          <Plus className="w-5 h-5 stroke-[2.4]" />
        </button>
        <MobileProfileButton />
      </div>
    </header>
  );
}
