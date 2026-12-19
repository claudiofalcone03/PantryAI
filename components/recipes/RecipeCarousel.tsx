"use client";

import React, { useState, useMemo, useRef, useEffect, useCallback } from "react";
import {
  Bookmark,
  Sparkles,
  Clock,
  Users,
  ChevronLeft,
  ChevronRight,
  BookmarkPlus,
  RefreshCw,
  Share2,
  Search,
  X,
  LayoutGrid,
  SlidersHorizontal,
  Columns,
  CheckCircle2,
} from "lucide-react";
import type { Recipe } from "@/types/firestore/recipeType";
import type { Product } from "@/types/firestore/productType";
import { findPantryMatch } from "@/lib/utils/ingredientMatcher";

interface RecipeCarouselProps {
  savedRecipes: Recipe[];
  antiWasteRecipes: Recipe[];
  selectedRecipeId: string | null;
  onSelectRecipe: (recipe: Recipe) => void;
  loadingAntiWaste?: boolean;
  onRefreshAntiWaste?: () => void;
  pantryProducts?: Product[];
}

type QuickFilter = "all" | "quick" | "ready" | "easy" | "medium";

export function RecipeCarousel({
  savedRecipes,
  antiWasteRecipes,
  selectedRecipeId,
  onSelectRecipe,
  loadingAntiWaste = false,
  onRefreshAntiWaste,
  pantryProducts = [],
}: RecipeCarouselProps) {
  const [activeTab, setActiveTab] = useState<"saved" | "anti_waste">("saved");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<QuickFilter>("all");
  const [viewMode, setViewMode] = useState<"carousel" | "grid">("carousel");
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const [scrollBounds, setScrollBounds] = useState({ canLeft: false, canRight: false });

  // Calcolo disponibilità ingredienti in dispensa con fuzzy matching per ciascuna ricetta
  const getPantryStats = useMemo(() => {
    return (recipe: Recipe) => {
      const ings = recipe.recipeIngredients || [];
      if (ings.length === 0) return { available: 0, total: 0, percent: 0 };

      let available = 0;
      for (const ing of ings) {
        const match = findPantryMatch(ing.name, pantryProducts);
        if (match.matched) available++;
      }

      const percent = Math.round((available / ings.length) * 100);
      return { available, total: ings.length, percent };
    };
  }, [pantryProducts]);

  const baseList = activeTab === "saved" ? savedRecipes : antiWasteRecipes;

  // Filtraggio dinamico per ricerca testuale e filtri rapidi
  const filteredList = useMemo(() => {
    return baseList.filter((rec) => {
      // 1. Filtro ricerca testuale
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim();
        const matchTitle = rec.recipeTitle.toLowerCase().includes(query);
        const matchDesc = rec.recipeDescription?.toLowerCase().includes(query) ?? false;
        const matchIngredients = rec.recipeIngredients.some((ing) =>
          ing.name.toLowerCase().includes(query)
        );
        if (!matchTitle && !matchDesc && !matchIngredients) {
          return false;
        }
      }

      // 2. Filtro rapido (tempo, ingredienti dispensa, difficoltà)
      if (activeFilter === "quick") {
        return rec.recipePrepTimeMinutes && rec.recipePrepTimeMinutes <= 25;
      }
      if (activeFilter === "ready") {
        const stats = getPantryStats(rec);
        return stats.percent >= 60 || stats.available === stats.total;
      }
      if (activeFilter === "easy") {
        return rec.recipeDifficulty === "facile";
      }
      if (activeFilter === "medium") {
        return (
          rec.recipeDifficulty === "media" || rec.recipeDifficulty === "difficile"
        );
      }

      return true;
    });
  }, [baseList, searchQuery, activeFilter, getPantryStats]);

  const handleResetFilters = () => {
    setSearchQuery("");
    setActiveFilter("all");
  };

  useEffect(() => {
    const el = carouselRef.current;
    if (!el || viewMode !== "carousel") return;

    const updateScrollBounds = () => {
      const canLeft = el.scrollLeft > 4;
      const canRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
      setScrollBounds((prev) =>
        prev.canLeft === canLeft && prev.canRight === canRight
          ? prev
          : { canLeft, canRight }
      );
    };

    const rafId = window.requestAnimationFrame(updateScrollBounds);
    el.addEventListener("scroll", updateScrollBounds, { passive: true });
    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(updateScrollBounds)
        : null;
    resizeObserver?.observe(el);

    return () => {
      window.cancelAnimationFrame(rafId);
      el.removeEventListener("scroll", updateScrollBounds);
      resizeObserver?.disconnect();
    };
  }, [viewMode, filteredList.length]);

  const scrollCarousel = useCallback((direction: "left" | "right") => {
    const el = carouselRef.current;
    if (!el) return;
    const step = Math.max(260, Math.round(el.clientWidth * 0.75));
    el.scrollBy({
      left: direction === "left" ? -step : step,
      behavior: "smooth",
    });
  }, []);

  return (
    <div className="w-full min-w-0 mb-4">
      {/* Tab Selector & Controlli Superiori */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3 px-0.5 min-w-0">
        <div className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-zinc-800/80 rounded-2xl border border-zinc-200 dark:border-zinc-700/60 max-w-full min-w-0 overflow-x-auto overflow-y-hidden overscroll-x-contain scrollbar-hide">
          <button
            type="button"
            onClick={() => {
              setActiveTab("saved");
              setActiveFilter("all");
            }}
            className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 ${
              activeTab === "saved"
                ? "bg-white dark:bg-zinc-900 text-emerald-700 dark:text-emerald-400 shadow-xs"
                : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
          >
            <Bookmark className="w-3.5 h-3.5 fill-current shrink-0" />
            <span>Le mie ricette</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
              {savedRecipes.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("anti_waste");
              setActiveFilter("all");
            }}
            className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 ${
              activeTab === "anti_waste"
                ? "bg-white dark:bg-zinc-900 text-amber-700 dark:text-amber-400 shadow-xs"
                : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span>Idee Anti-Spreco</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">
              {antiWasteRecipes.length}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Toggle Vista (Carosello orizzontale vs Griglia) */}
          <div className="flex items-center bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-xl border border-zinc-200 dark:border-zinc-700/60">
            <button
              type="button"
              onClick={() => setViewMode("carousel")}
              title="Vista carosello orizzontale"
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                viewMode === "carousel"
                  ? "bg-white dark:bg-zinc-900 text-emerald-600 dark:text-emerald-400 shadow-xs"
                  : "text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
              }`}
            >
              <Columns className="w-3.5 h-3.5 rotate-90" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              title="Vista a griglia compatta"
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                viewMode === "grid"
                  ? "bg-white dark:bg-zinc-900 text-emerald-600 dark:text-emerald-400 shadow-xs"
                  : "text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Bottone Rigenera Idee Anti-Spreco */}
          {activeTab === "anti_waste" && onRefreshAntiWaste && (
            <button
              type="button"
              onClick={onRefreshAntiWaste}
              disabled={loadingAntiWaste}
              title="Rigenera idee anti-spreco dallo chef"
              className="p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-500 hover:text-amber-600 transition-colors shadow-xs cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingAntiWaste ? "animate-spin" : ""}`} />
            </button>
          )}
        </div>
      </div>

      {/* Barra di Ricerca e Filtri Tag Rapidi (visibile se ci sono ricette nella categoria) */}
      {baseList.length > 0 && (
        <div className="mb-3 space-y-2">
          {/* Input Ricerca */}
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cerca ricetta per titolo, ingrediente..."
              className="w-full pl-9 pr-8 py-2 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs text-zinc-800 dark:text-zinc-200 placeholder-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 shadow-2xs transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 rounded-full"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Chip Filtri Rapidi */}
          <div className="flex items-center gap-1.5 overflow-x-auto overflow-y-hidden overscroll-x-contain pb-1 -mx-3 px-3 sm:mx-0 sm:px-0 horizontal-scroll-fade scrollbar-hide text-xs">
            <button
              type="button"
              onClick={() => setActiveFilter("all")}
              className={`px-2.5 py-1 rounded-xl font-semibold transition-all shrink-0 cursor-pointer ${
                activeFilter === "all"
                  ? "bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 shadow-xs"
                  : "bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300"
              }`}
            >
              Tutte ({baseList.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveFilter("quick")}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-xl font-semibold transition-all shrink-0 cursor-pointer ${
                activeFilter === "quick"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-emerald-300"
              }`}
            >
              <Clock className="w-3 h-3 text-emerald-500" />
              <span>≤ 25 min</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveFilter("ready")}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-xl font-semibold transition-all shrink-0 cursor-pointer ${
                activeFilter === "ready"
                  ? "bg-teal-600 text-white shadow-xs"
                  : "bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-teal-300"
              }`}
            >
              <CheckCircle2 className="w-3 h-3 text-teal-500" />
              <span>Pronta in dispensa</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveFilter("easy")}
              className={`px-2.5 py-1 rounded-xl font-semibold transition-all shrink-0 cursor-pointer ${
                activeFilter === "easy"
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-indigo-300"
              }`}
            >
              Facile
            </button>

            <button
              type="button"
              onClick={() => setActiveFilter("medium")}
              className={`px-2.5 py-1 rounded-xl font-semibold transition-all shrink-0 cursor-pointer ${
                activeFilter === "medium"
                  ? "bg-purple-600 text-white shadow-xs"
                  : "bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-purple-300"
              }`}
            >
              Media/Difficile
            </button>
          </div>
        </div>
      )}

      {/* Caricamento Idee Anti-Spreco */}
      {loadingAntiWaste && activeTab === "anti_waste" && baseList.length === 0 ? (
        <div className="flex gap-3 overflow-x-auto overflow-y-hidden overscroll-x-contain pb-2 -mx-3 px-3 sm:mx-0 sm:px-0 scrollbar-hide">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="w-[min(255px,calc(100%-1.75rem))] sm:w-[255px] shrink-0 h-36 rounded-3xl bg-zinc-100 dark:bg-zinc-800 animate-pulse p-4 border border-zinc-200 dark:border-zinc-700/50"
            />
          ))}
        </div>
      ) : baseList.length === 0 ? (
        /* Stato Nessun Elemento nel Tab */
        <div className="p-5 rounded-3xl border border-dashed border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/30 text-center">
          <div className="w-10 h-10 mx-auto mb-2 rounded-2xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-400">
            {activeTab === "saved" ? (
              <BookmarkPlus className="w-5 h-5" />
            ) : (
              <Sparkles className="w-5 h-5 text-amber-500" />
            )}
          </div>
          <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
            {activeTab === "saved"
              ? "Nessuna ricetta salvata al momento"
              : "Nessuna idea anti-spreco generata"}
          </p>
          <p className="text-[11px] text-zinc-400 mt-1 max-w-sm mx-auto">
            {activeTab === "saved"
              ? "Chiedi una ricetta allo Chef AI nella chat sotto e tocca 'Salva nel Ricettario' per conservarla qui."
              : "Genera suggerimenti anti-spreco cliccando sul pulsante sottostante o chiedendo allo Chef."}
          </p>
          {activeTab === "anti_waste" && onRefreshAntiWaste && (
            <button
              type="button"
              onClick={onRefreshAntiWaste}
              disabled={loadingAntiWaste}
              className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-semibold text-xs shadow-sm transition-colors cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{loadingAntiWaste ? "Generazione ricetta..." : "Genera ricette anti-spreco con AI"}</span>
            </button>
          )}
        </div>
      ) : filteredList.length === 0 ? (
        /* Stato Nessun Risultato dal Filtro */
        <div className="p-5 rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/40 text-center">
          <SlidersHorizontal className="w-7 h-7 mx-auto mb-2 text-zinc-400" />
          <p className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
            Nessuna ricetta corrisponde ai filtri selezionati
          </p>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
            Prova a modificare il termine di ricerca o seleziona un altro filtro.
          </p>
          <button
            type="button"
            onClick={handleResetFilters}
            className="mt-2.5 px-3 py-1.5 rounded-xl bg-zinc-200 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 font-bold text-xs hover:bg-zinc-300 transition-colors cursor-pointer"
          >
            Azzera filtri
          </button>
        </div>
      ) : (
        /* Visualizzazione Ricette: Carosello Orizzontale o Griglia */
        <div className="relative min-w-0">
          {viewMode === "carousel" && scrollBounds.canLeft && (
            <button
              type="button"
              onClick={() => scrollCarousel("left")}
              aria-label="Scorri ricette a sinistra"
              title="Scorri a sinistra"
              className="hidden sm:flex items-center justify-center absolute left-1 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-white/95 dark:bg-zinc-900/95 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 shadow-md hover:bg-emerald-50 hover:text-emerald-700 dark:hover:bg-emerald-950/60 dark:hover:text-emerald-300 transition-all cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}

          <div
            ref={viewMode === "carousel" ? carouselRef : undefined}
            data-fade-left={viewMode === "carousel" && scrollBounds.canLeft ? "true" : undefined}
            data-fade-right={viewMode === "carousel" && scrollBounds.canRight ? "true" : undefined}
            className={
              viewMode === "grid"
                ? "grid grid-cols-1 sm:grid-cols-2 gap-3"
                : "flex gap-3 overflow-x-auto overflow-y-hidden overscroll-x-contain snap-x snap-proximity horizontal-scroll-fade scrollbar-hide -mx-3 px-3 scroll-px-3 py-1 pb-2.5 sm:mx-0 sm:px-0 sm:scroll-px-8"
            }
          >
            {filteredList.map((rec, idx) => {
              const isSelected = selectedRecipeId === (rec.recipeId || `recipe-${idx}`);
              const pantryStats = getPantryStats(rec);

              return (
                <div
                  key={rec.recipeId || idx}
                  onClick={() => onSelectRecipe(rec)}
                  className={`p-4 rounded-3xl border transition-all cursor-pointer flex flex-col justify-between select-none ${
                    viewMode === "carousel"
                      ? "w-[min(265px,calc(100%-1.75rem))] sm:w-[265px] shrink-0 snap-start"
                      : "w-full min-w-0"
                  } ${
                    isSelected
                      ? "bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-500 dark:border-emerald-500 ring-1 ring-emerald-500/25 shadow-md shadow-emerald-500/10"
                      : "bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 hover:shadow-xs"
                  }`}
                >
                <div>
                  {/* Badge & Condivisione */}
                  <div className="flex items-center justify-between gap-1 mb-2">
                    <div className="flex items-center gap-1">
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${
                          rec.recipeIsAntiWaste
                            ? "bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300"
                            : "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300"
                        }`}
                      >
                        {rec.recipeIsAntiWaste ? "Anti-Spreco" : "Ricetta"}
                      </span>

                      {rec.recipeDifficulty && (
                        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 capitalize">
                          {rec.recipeDifficulty}
                        </span>
                      )}
                    </div>

                    {rec.recipeSharedWithPantryId && (
                      <span className="text-[10px] text-blue-600 dark:text-blue-400 flex items-center gap-1 font-medium">
                        <Share2 className="w-3 h-3" />
                        Condivisa
                      </span>
                    )}
                  </div>

                  {/* Titolo Ricetta */}
                  <h4 className="font-bold text-sm text-zinc-900 dark:text-zinc-100 line-clamp-2 leading-snug">
                    {rec.recipeTitle}
                  </h4>

                  {/* Badge Disponibilità Ingredienti in Dispensa */}
                  {pantryStats.total > 0 && (
                    <div className="mt-2 flex items-center gap-1.5">
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          pantryStats.percent >= 70
                            ? "bg-emerald-500"
                            : pantryStats.percent > 0
                            ? "bg-amber-500"
                            : "bg-zinc-400"
                        }`}
                      />
                      <span className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">
                        {pantryStats.available}/{pantryStats.total} ingredienti in dispensa ({pantryStats.percent}%)
                      </span>
                    </div>
                  )}
                </div>

                {/* Footer Card con Tempo e Ingredienti */}
                <div className="mt-3 pt-2.5 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                  <div className="flex items-center gap-2">
                    {rec.recipePrepTimeMinutes && (
                      <span className="flex items-center gap-1 font-medium">
                        <Clock className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                        {rec.recipePrepTimeMinutes}m
                      </span>
                    )}
                    {rec.recipeServings && (
                      <span className="flex items-center gap-1 font-medium">
                        <Users className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                        {rec.recipeServings}p
                      </span>
                    )}
                  </div>

                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold text-[11px] flex items-center">
                    {isSelected ? "Espansa" : "Apri"}
                    <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                </div>
                </div>
              );
            })}
          </div>

          {viewMode === "carousel" && scrollBounds.canRight && (
            <button
              type="button"
              onClick={() => scrollCarousel("right")}
              aria-label="Scorri ricette a destra"
              title="Scorri a destra"
              className="hidden sm:flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-white/95 dark:bg-zinc-900/95 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 shadow-md hover:bg-emerald-50 hover:text-emerald-700 dark:hover:bg-emerald-950/60 dark:hover:text-emerald-300 transition-all cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
