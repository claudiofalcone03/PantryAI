"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Search, RotateCcw, X } from "lucide-react";
import {
  FOOD_ICON_REGISTRY,
  ITEM_ICON_GROUPS,
  normalizeIconIdentifier,
} from "@/lib/utils/foodIcons";
import { FoodIcon } from "./FoodIcon";

interface FoodIconPickerProps {
  /** Icona attualmente selezionata (ID o vecchia emoji) */
  selectedIcon?: string | null;
  /** Titolo opzionale mostrato sopra la ricerca (es. "Scegli icona per Latticini") */
  title?: string;
  /** Callback alla selezione di un'icona */
  onSelect: (iconId: string) => void;
  /** Callback opzionale per il ripristino dell'icona automatica/default */
  onReset?: () => void;
  resetLabel?: string;
  /** Callback alla chiusura (Escape o click esterno) */
  onClose: () => void;
  /** Se true, renderizza il selettore in-flow invece di un popover absolute (evita tagli dentro container scrollabili) */
  inline?: boolean;
  /** Classe opzionale per posizionamento personalizzato del popover */
  className?: string;
}

/**
 * Popover ricercabile per la selezione delle icone SVG alimentari e casa
 * (Iconito Food + Fluent Emoji Flat).
 */
export function FoodIconPicker({
  selectedIcon,
  title,
  onSelect,
  onReset,
  resetLabel = "Ripristina automatica",
  onClose,
  inline = false,
  className = "top-12 left-0",
}: FoodIconPickerProps) {
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  const normalizedSelected = normalizeIconIdentifier(selectedIcon);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [onClose]);

  const filteredGroups = useMemo(() => {
    const q = query
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");

    if (!q) return ITEM_ICON_GROUPS;

    return ITEM_ICON_GROUPS.map((group) => ({
      ...group,
      icons: group.icons.filter((id) => {
        const def = FOOD_ICON_REGISTRY[id];
        if (!def) return false;
        const haystack = `${def.label} ${def.tags ?? ""} ${def.id}`
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "");
        return haystack.includes(q);
      }),
    })).filter((g) => g.icons.length > 0);
  }, [query]);

  return (
    <div
      ref={containerRef}
      className={`${
        inline
          ? "relative w-full mt-2"
          : `absolute z-50 w-72 sm:w-80 ${className}`
      } bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-72`}
    >
      {/* Header + Barra ricerca */}
      <div className="p-2.5 pb-2 border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/90 space-y-1.5 shrink-0">
        {title && (
          <div className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 px-0.5 truncate">
            {title}
          </div>
        )}
        <div className="relative flex items-center">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cerca icona (es. olio, yogurt, pollo)..."
            aria-label="Cerca icona"
            className="w-full h-8 pl-8 pr-7 text-xs rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Pulisci ricerca"
              className="absolute right-2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Griglia Categorie */}
      <div className="p-2.5 overflow-y-auto overscroll-contain flex-1 space-y-3">
        {filteredGroups.length === 0 ? (
          <p className="text-xs text-center text-zinc-400 py-6">
            Nessuna icona trovata per &ldquo;{query}&rdquo;
          </p>
        ) : (
          filteredGroups.map((group) => (
            <div key={group.id}>
              <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 px-1 mb-1.5">
                {group.title}
              </div>
              <div className="grid grid-cols-6 gap-1">
                {group.icons.map((iconId) => {
                  const def = FOOD_ICON_REGISTRY[iconId];
                  const isSelected = normalizedSelected === iconId;
                  return (
                    <button
                      key={`${group.id}-${iconId}`}
                      type="button"
                      title={def?.label || iconId}
                      aria-label={def?.label || iconId}
                      aria-pressed={isSelected}
                      onClick={() => onSelect(iconId)}
                      className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all active:scale-90 cursor-pointer ${
                        isSelected
                          ? "bg-emerald-50 dark:bg-emerald-950/60 ring-2 ring-emerald-500 shadow-2xs"
                          : "hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      }`}
                    >
                      <FoodIcon icon={iconId} size={26} />
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Footer Ripristino */}
      {onReset && (
        <div className="p-2 border-t border-zinc-100 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/90 shrink-0">
          <button
            type="button"
            onClick={onReset}
            className="w-full py-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 inline-flex items-center justify-center gap-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{resetLabel}</span>
          </button>
        </div>
      )}
    </div>
  );
}
