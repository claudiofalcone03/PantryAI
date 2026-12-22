"use client";

import { useEffect, useRef, useState } from "react";
import { WifiOff, RefreshCw, CheckCircle2 } from "lucide-react";
import { waitForPendingWrites } from "firebase/firestore";
import { db } from "@/lib/firebase";

export function OfflineBanner() {
  const [isOnline, setIsOnline] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [showSyncedSuccess, setShowSyncedSuccess] = useState(false);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const clearHideTimer = () => {
      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
    };

    // Sincronizza stato iniziale con navigator.onLine
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsOnline(navigator.onLine);

    const handleOnline = async () => {
      clearHideTimer();
      setIsOnline(true);
      setIsSyncing(true);
      try {
        await waitForPendingWrites(db);
        setShowSyncedSuccess(true);
        hideTimerRef.current = setTimeout(() => {
          setShowSyncedSuccess(false);
          hideTimerRef.current = null;
        }, 3500);
      } catch (err) {
        console.warn("[OfflineBanner] Avviso attesa scritture pendenti Firestore:", err);
      } finally {
        setIsSyncing(false);
      }
    };

    const handleOffline = () => {
      clearHideTimer();
      setIsOnline(false);
      setIsSyncing(false);
      setShowSyncedSuccess(false);
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      clearHideTimer();
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  if (isOnline && !isSyncing && !showSyncedSuccess) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={`w-full py-1.5 px-4 text-xs font-medium flex items-center justify-center gap-2 transition-all duration-300 z-50 select-none ${
        !isOnline
          ? "bg-amber-500/90 text-amber-950 dark:bg-amber-600/90 dark:text-amber-100 shadow-sm backdrop-blur-xs"
          : isSyncing
          ? "bg-blue-500/90 text-blue-950 dark:bg-blue-600/90 dark:text-blue-100 backdrop-blur-xs"
          : "bg-emerald-600/90 text-white backdrop-blur-xs"
      }`}
    >
      {!isOnline ? (
        <>
          <WifiOff className="w-3.5 h-3.5 shrink-0 animate-pulse" />
          <span>
            <strong>Modalità offline attiva:</strong> le modifiche vengono salvate nella cache locale di Firestore e sincronizzate automaticamente al ritorno online.
          </span>
        </>
      ) : isSyncing ? (
        <>
          <RefreshCw className="w-3.5 h-3.5 shrink-0 animate-spin" />
          <span>Riconnesso: sincronizzazione cache locale Firestore in corso...</span>
        </>
      ) : showSyncedSuccess ? (
        <>
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>Sincronizzazione completata con successo! Dati aggiornati.</span>
        </>
      ) : null}
    </div>
  );
}
