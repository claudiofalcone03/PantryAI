"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAssistant } from "@/context/AssistantContext";

/**
 * Deep-link per `/assistente`: apre l'Assistente Dispensa Copilot
 * e riporta l'utente alla vista Dispensa sottostante evitando errori 404.
 */
export default function AssistenteDeepLinkPage() {
  const router = useRouter();
  const { openAssistant } = useAssistant();

  useEffect(() => {
    openAssistant();
    router.replace("/inventario");
  }, [openAssistant, router]);

  return null;
}
