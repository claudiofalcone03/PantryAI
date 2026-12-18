"use client";

import React, { useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { DownNavbar } from "@/components/layout/DownNavbar";
import { DesktopSidebar } from "@/components/layout/DesktopSidebar";
import { GlobalVoiceFab } from "@/components/voice/GlobalVoiceFab";
import { OfflineBanner } from "@/components/offline/OfflineBanner";
import { useAssistant } from "@/context/AssistantContext";

const AssistantChatModal = dynamic(
  () => import("@/components/assistant/AssistantChatModal").then((mod) => mod.AssistantChatModal),
  { ssr: false }
);

function subscribeDesktop(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const mql = window.matchMedia("(min-width: 768px)");
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function getDesktopSnapshot() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(min-width: 768px)").matches;
}

function getServerDesktopSnapshot() {
  return false;
}

export function AppLayoutShell({ children }: { children: React.ReactNode }) {
  const { isAssistantOpen, closeAssistant } = useAssistant();
  const isDesktop = useSyncExternalStore(
    subscribeDesktop,
    getDesktopSnapshot,
    getServerDesktopSnapshot
  );

  return (
    <div className="flex min-h-screen md:h-screen md:max-h-screen md:overflow-hidden bg-zinc-50 dark:bg-zinc-950">
      {/* Sidebar montata SOLO su Desktop per azzerare overhead su iPhone */}
      {isDesktop && <DesktopSidebar />}

      {/* Area Contenuto Principale: su desktop è h-screen flex flex-col overflow-hidden */}
      <div
        id="main-content-column"
        className="flex-1 flex flex-col min-w-0 min-h-screen md:min-h-0 md:h-screen md:max-h-screen md:overflow-hidden pb-[calc(4rem+env(safe-area-inset-bottom)+1.5rem)] md:pb-0 transition-all duration-200"
      >
        <OfflineBanner />
        {children}

        {/* Componenti mobile montati SOLO su mobile */}
        {!isDesktop && (
          <>
            <GlobalVoiceFab />
            <DownNavbar />
          </>
        )}
      </div>

      {/* Assistente AI caricato dinamicamente solo quando aperto */}
      {isAssistantOpen && (
        isDesktop ? (
          <aside
            aria-label="Assistente AI Dispensa Split View"
            className="flex flex-col w-[420px] lg:w-[460px] xl:w-[480px] h-screen max-h-screen border-l border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shrink-0 z-20 shadow-xl overflow-hidden"
          >
            <AssistantChatModal
              isOpen={true}
              onClose={closeAssistant}
              mode="docked"
            />
          </aside>
        ) : (
          <div>
            <AssistantChatModal
              isOpen={true}
              onClose={closeAssistant}
              mode="modal"
            />
          </div>
        )
      )}
    </div>
  );
}
