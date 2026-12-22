import type { GenkitFlowMetadata } from "./types";

export type { GenkitFlowMetadata };

const ACTIVE_MODEL = process.env.GEMINI_MODEL || "gemini-3.1-flash-lite";

export const GENKIT_FLOWS_MANIFEST: GenkitFlowMetadata[] = [
  {
    id: "analyzeImageProductsFlow",
    name: "Smart Vision Multi-Alimento & OCR Scadenze",
    category: "Vision",
    description:
      "Riconosce fino a 8 alimenti simultaneamente da scatto fotocamera o upload file, estrae date di scadenza (OCR) e stima la shelf-life dei freschi.",
    model: ACTIVE_MODEL,
    inputDescription: "Immagine Base64 JPEG/PNG/WebP/HEIC (<=4.5MB), Categorie dispensa opzionali",
    outputDescription: "Elenco alimenti rilevati con categoria validata, quantità, scadenza ISO, shelf-life e confidenza",
    clientSurfaces: {
      mobile: ["Modal Scansione Barcode / Foto IA", "Sheet Revisione Vision"],
      desktop: ["Modal Scanner Web / Upload Immagine", "Sheet Revisione Vision"],
    },
  },
  {
    id: "voiceDictationParserFlow",
    name: "Smart Voice Dictation & Multi-Action Parser",
    category: "Voice",
    description:
      "Trascrizione audio ad alta precisione e comprensione semantica dell'intento (apertura, congelamento, consumo, aggiunta spesa, carico dispensa).",
    model: ACTIVE_MODEL,
    inputDescription: "Audio Base64 WebM/MP4, MIME type, Prodotti esistenti per matching deterministico",
    outputDescription: "Trascrizione fedele + Array di azioni strutturate pronte per esecuzione",
    clientSurfaces: {
      mobile: ["Floating Voice Button (FAB)", "Modal Dettatura Vocale", "Input Vocale Chat"],
      desktop: ["Modal Dettatura Vocale", "Input Vocale Copilot Split View"],
    },
  },
  {
    id: "pantryCopilotFlow",
    name: "Pantry Copilot Chatbot con Azioni Proposte",
    category: "Chat",
    description:
      "Assistente intelligente globale della dispensa. Risponde a domande sulle scorte e formula azioni operative approvabili in un tap (incluse preferenze memoria).",
    model: ACTIVE_MODEL,
    inputDescription: "Messaggio utente, Cronologia conversazione, Stato snapshot scorte, scadenze e profilo dietetico",
    outputDescription: "Testo risposta naturale in Markdown + Array proposedActions validate con Zod",
    clientSurfaces: {
      mobile: ["Bottom Sheet Chat Assistente", "Bottom Bar Tasto Assistente"],
      desktop: ["Docked Aside Split View (colonna destra)", "Header Tasto Assistente"],
    },
  },
  {
    id: "memorySpecialistFlow",
    name: "Subagente Memoria & Preferenze Dietetiche",
    category: "Chat",
    description:
      "Subagente dedicato a riconoscere rapidamente gusti, avversioni, regimi alimentari, allergie e abitudini per proporne il salvataggio nella memoria IA.",
    model: ACTIVE_MODEL,
    inputDescription: "Messaggio utente, Cronologia breve, Contesto dietetico attuale",
    outputDescription: "Conferma empatica + Action card add_memory_fact validata (mai falsi successi)",
    clientSurfaces: {
      mobile: ["Bottom Sheet Chat Assistente (fast-path preferenze)"],
      desktop: ["Docked Aside Split View (fast-path preferenze)"],
    },
  },
  {
    id: "recipeChatbotFlow",
    name: "Chef AI Culinario & Ricette Chatbot",
    category: "Chat",
    description:
      "Chef culinario focalizzato su consigli gastronomici personalizzati, dosi e tecniche per cucinare gli ingredienti della dispensa rispettando allergie e dieta.",
    model: ACTIVE_MODEL,
    inputDescription: "Domanda utente, Cronologia chat (cap 12), Ingredienti dispensa, Contesto dietetico",
    outputDescription: "Consiglio dello chef o ricetta passo-passo",
    clientSurfaces: {
      mobile: ["Pagina Ricettario tab Chef Chat"],
      desktop: ["Pagina Ricettario tab Chef Chat a schermo intero"],
    },
  },
  {
    id: "recipeExpirationFlow",
    name: "Generazione Ricette Anti-Spreco da Scadenze",
    category: "Recipes",
    description:
      "Genera ricette creative per valorizzare e consumare immediatamente i prodotti in scadenza critica, azzerando gli sprechi domestici.",
    model: ACTIVE_MODEL,
    inputDescription: "Elenco prodotti in scadenza imminente con quantità, Contesto dietetico",
    outputDescription: "Ricetta completa anti-spreco strutturata",
    clientSurfaces: {
      mobile: ["Pagina Ricettario (Pulsante 'Crea da scadenze')", "Card Spreco"],
      desktop: ["Pagina Ricettario (Pulsante 'Crea da scadenze')", "Card Spreco"],
    },
  },
  {
    id: "recipeFromIngredientsFlow",
    name: "Generazione Ricette da Ingredienti Selezionati",
    category: "Recipes",
    description:
      "Crea un piatto gustoso basandosi rigorosamente sugli ingredienti selezionati manualmente dall'utente nella dispensa.",
    model: ACTIVE_MODEL,
    inputDescription: "Elenco ingredienti selezionati con quantità, Contesto dietetico",
    outputDescription: "Ricetta pratica e gustosa",
    clientSurfaces: {
      mobile: ["Pagina Ricettario (Selezione Multipla Dispensa)"],
      desktop: ["Pagina Ricettario (Selezione Multipla Dispensa)"],
    },
  },
  {
    id: "generateMealInstructionsFlow",
    name: "Generazione Procedimento Ricetta On-Demand",
    category: "Recipes",
    description:
      "Genera passaggi cronologici passo-passo e tempo stimato per un piatto pianificato nel calendario settimanale rispettando il profilo dietetico.",
    model: ACTIVE_MODEL,
    inputDescription: "Titolo piatto, Ingredienti, Note chef, Contesto dietetico",
    outputDescription: "Array istruzioni (3-6 passaggi) e prepTimeMinutes",
    clientSurfaces: {
      mobile: ["Modal Dettaglio Pasto (Piano Settimanale)"],
      desktop: ["Modal Dettaglio Pasto (Piano Settimanale)"],
    },
  },
  {
    id: "antiWasteWeeklyPlanFlow",
    name: "Pianificazione Settimanale Anti-Spreco (7 Giorni x 4 Pasti)",
    category: "Planning",
    description:
      "Pianifica l'intera settimana distribuendo i cibi in scadenza nei primi giorni (Lun-Mer) e bilanciando colazione, pranzo, merenda e cena.",
    model: ACTIVE_MODEL,
    inputDescription: "7 date della settimana, Cibi in scadenza, Cibi disponibili, Contesto dietetico",
    outputDescription: "Mappa settimanale strutturata per data e pasti con flag anti-spreco e ingredienti",
    clientSurfaces: {
      mobile: ["Pagina Piano Settimanale (Tasto 'Pianifica Settimana con AI')"],
      desktop: ["Pagina Piano Settimanale (Tasto 'Pianifica Settimana con AI')"],
    },
  },
  {
    id: "singleMealSuggestionFlow",
    name: "Consiglio Singolo Pasto Mirato",
    category: "Planning",
    description:
      "Suggerisce un piatto specifico per un singolo slot orario (es. Pranzo del Giovedì) ottimizzando l'inventario domestico e le preferenze alimentari.",
    model: ACTIVE_MODEL,
    inputDescription: "Slot (colazione/pranzo/merenda/cena), Giorno, Cibi in scadenza, Altri cibi, Contesto dietetico",
    outputDescription: "Titolo piatto, note dello chef e ingredienti necessari",
    clientSurfaces: {
      mobile: ["Modal Assegna Pasto (Pulsante 'Consiglia con AI')"],
      desktop: ["Modal Assegna Pasto (Pulsante 'Consiglia con AI')"],
    },
  },
  {
    id: "extractStructuredRecipeFlow",
    name: "Estrattore Strutturato Ricette & Ingredienti Atomici",
    category: "Recipes",
    description:
      "Estrae e normalizza ricette da risposte conversazionali in formato schema JSON atomico, isolando singoli ingredienti, dosi e passaggi di cucina.",
    model: ACTIVE_MODEL,
    inputDescription: "Testo conversazionale o markdown ricetta dello Chef, flag anti-spreco opzionale",
    outputDescription: "Oggetto ricetta con titolo pulito, dosi separate, passaggi ordinati e metadati",
    clientSurfaces: {
      mobile: ["Pagina Ricettario (Pulsante 'Salva nel Ricettario')", "Carosello Ricette Anti-Spreco"],
      desktop: ["Pagina Ricettario (Pulsante 'Salva nel Ricettario')", "Carosello Ricette Anti-Spreco"],
    },
  },
  {
    id: "detectMemoryPrinciplesFlow",
    name: "Rilevamento Principi Atomici della Memoria IA",
    category: "Chat",
    description:
      "Analizza in background le interazioni dell'utente ed estrae principi atomici, gusti, abitudini e vincoli dietetici per personalizzare permanentemente ZenChef.",
    model: ACTIVE_MODEL,
    inputDescription: "Messaggio utente, Principi già memorizzati (de-duplicazione)",
    outputDescription: "Array di fatti atomici estratti con categoria (dieta, gusti, abitudini, famiglia)",
    clientSurfaces: {
      mobile: ["Chat ZenChef", "Pantry Copilot", "Pagina Memoria & Preferenze IA (/profilo/memoria)"],
      desktop: ["Chat ZenChef", "Pantry Copilot", "Pagina Memoria & Preferenze IA (/profilo/memoria)"],
    },
  },
];
