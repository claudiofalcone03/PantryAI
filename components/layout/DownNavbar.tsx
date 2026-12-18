"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Trash2,
  Refrigerator,
  ChefHat,
  ShoppingCart,
  Settings,
  CalendarDays,
} from "lucide-react";
import {
  ALL_APP_SCREENS,
  DEFAULT_NAV_TABS,
  type AppNavScreen,
} from "@/lib/firestore/userProfile";
import { usePantryData } from "@/context/PantryDataContext";

const ICON_MAP = {
  Refrigerator,
  ShoppingCart,
  ChefHat,
  CalendarDays,
  Trash2,
  Settings,
};

export function DownNavbar() {
  const pathname = usePathname();
  const { userProfile, shoppingListItems } = usePantryData();
  const [overrideTabIds, setOverrideTabIds] = useState<string[] | null>(null);
  const [cachedTabIds] = useState<string[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const local = localStorage.getItem("user_nav_tabs");
        if (local) {
          const parsed = JSON.parse(local);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      } catch {
        // Fallback default
      }
    }
    return DEFAULT_NAV_TABS;
  });

  // Ascolta aggiornamenti locali in tempo reale dalla schermata Profilo
  useEffect(() => {
    const handleTabsUpdated = (e: Event) => {
      const custom = e as CustomEvent<{ tabs: string[] }>;
      if (custom.detail?.tabs && Array.isArray(custom.detail.tabs)) {
        setOverrideTabIds(custom.detail.tabs);
      }
    };

    window.addEventListener("nav-tabs-updated", handleTabsUpdated);
    return () => {
      window.removeEventListener("nav-tabs-updated", handleTabsUpdated);
    };
  }, []);

  const activeTabIds =
    overrideTabIds ??
    (userProfile?.userProfileNavTabs && userProfile.userProfileNavTabs.length > 0
      ? userProfile.userProfileNavTabs
      : cachedTabIds);

  const pendingShoppingCount = shoppingListItems.filter(
    (item) => item.listItemStatus !== "purchased"
  ).length;

  // Costruisce la lista di schede ordinate
  const navItems = activeTabIds
    .map((id) => ALL_APP_SCREENS.find((s) => s.id === id))
    .filter(Boolean) as AppNavScreen[];

  return (
    <nav
      aria-label="Navigazione principale"
      className="fixed bottom-0 left-0 right-0 z-50 bg-white/85 dark:bg-zinc-900/85 backdrop-blur-xl border-t border-zinc-200/80 dark:border-zinc-800/80 pb-[env(safe-area-inset-bottom,0px)]"
    >
      <div className="flex items-center justify-around h-16 px-1.5 max-w-lg mx-auto">
        {navItems.map((item) => {
          const isActive =
            pathname === item.href ||
            pathname.startsWith(`${item.href}/`);
          const Icon = ICON_MAP[item.iconName];
          const showBadge = item.id === "spesa" && pendingShoppingCount > 0;

          return (
            <Link
              key={item.id}
              href={item.href}
              prefetch={true}
              aria-current={isActive ? "page" : undefined}
              className={`flex flex-col items-center justify-center flex-1 h-full gap-0.5 min-w-0 touch-manipulation select-none active:scale-95 transition-transform ${
                isActive
                  ? "text-emerald-600 dark:text-emerald-400 font-semibold"
                  : "text-zinc-500 dark:text-zinc-400"
              }`}
            >
              <div
                className={`relative flex items-center justify-center px-3 py-1 rounded-full transition-colors ${
                  isActive ? "bg-emerald-500/12 dark:bg-emerald-400/15" : ""
                }`}
              >
                <Icon
                  className={`w-5 h-5 ${
                    isActive ? "stroke-[2.4px]" : "stroke-[1.9px]"
                  }`}
                />
                {showBadge && (
                  <span className="absolute -top-0.5 right-1 min-w-[16px] h-4 px-1 rounded-full bg-emerald-600 text-white text-[9px] font-bold flex items-center justify-center leading-none">
                    {pendingShoppingCount > 99 ? "99+" : pendingShoppingCount}
                  </span>
                )}
              </div>
              <span
                className={`text-[10px] truncate w-full text-center leading-tight ${
                  isActive ? "opacity-100 font-semibold" : "opacity-85 font-medium"
                }`}
              >
                {item.name}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
