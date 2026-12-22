---
trigger: always_on
description: Guardrail architetturali, di sicurezza, integrità dati, AI/Genkit, MCP e deploy per il backend modulare di PantryAI (PWA + SwiftUI iOS).
---

# PantryAI — Backend & Architecture Guardrails

Queste regole sono vincolanti per ogni modifica al codice in questo workspace (target: **PWA Next.js** su PC/tablet/smartphone + futura **app nativa iOS Swift / SwiftUI**).

## 1. Architettura Modulare Multi-Piattaforma
- **Confine ibrido**: CRUD real-time e offline direttamente su Cloud Firestore (Firebase Web SDK + Firebase iOS SDK); logica server-side, AI e operazioni privilegiate in `lib/server/` e `lib/genkit/`, esposte via REST JSON `/api/v1/*`.
- **Envelope API uniforme** (compatibile `Codable` SwiftUI):
  - Successo: `{ ok: true, data }`
  - Errore: `{ ok: false, error: { code, message, details? } }`
- **Pure Domain Layer**: `lib/domain/` deve restare **100% puro TypeScript** — **zero import** da `firebase`, `firebase-admin`, `next` o `react`.
- **Thin Wrappers**: `lib/genkit/genkit.ts` espone solo sottili wrapper `"use server"` verso `lib/genkit/flows/*` e `lib/server/*`; vietato mettere logica di business esclusiva delle Server Actions non raggiungibile da REST.
- **Modularità**: mantenere file coesi per dominio; non creare né ampliare file monolitici oltre ~600 righe.

## 2. Sicurezza & Autenticazione (Bloccanti)
- **Autenticazione API obbligatoria**: ogni endpoint `/api/v1/*` e `/api/notifications/test` DEVE validare il JWT via `verifyFirebaseBearerToken` (`adminAuth.verifyIdToken`) in **tutti** gli ambienti (dev e prod). Derivare sempre `uid` dal token, **mai** dal body della richiesta.
- **Protezione `GEMINI_API_KEY`**: mai restituire la chiave master ai client o passarla in querystring da browser/iOS. Per Gemini Live usare esclusivamente **Ephemeral Tokens** (`v1alpha/auth_tokens` → `BidiGenerateContentConstrained?access_token=...`).
- **Endpoint schedulati (`/api/cron/*`)**: sempre **fail-closed** (`if (!cronSecret || authHeader !== "Bearer " + cronSecret) return 401`). Non restituire mai `email` o `userId` nella risposta JSON.
- **Token MCP**: mai salvare token in chiaro su `/users/{uid}`. Salvare solo l'hash **SHA-256** nella collection privata `mcpTokens/{tokenHash}` (inaccessibile dai client via rules).
- **Zero segreti o path hardcodati**: vietato hardcodare path locali (`/Users/...`), `pantryId` reali o `projectId` di fallback nel sorgente. Nessuna route di test/debug deve essere esposta in produzione.
- **Telemetria CSV**: generare `timestamp` solo lato server, sanitizzare ogni campo con `sanitizeCsvValue` contro formula injection e creare gli header file in modo atomico (`fs.open(..., "wx")`).

## 3. Firestore, Security Rules, Offline & Integrità Dati
- **Delega obbligatoria `firestore.rules`**: per creare, modificare o rifattorizzare `firestoreCLI/firestore.rules`, delegare **sempre** al subagent `firestore-rules-author`; non modificare il file direttamente nell'agente principale.
- **Ordine di deploy sicuro**: non deployare mai `firestore.rules` che dipendono da campi migrati (`pantryMemberIds`, `mcpTokens`) prima di aver eseguito `scripts/migrate-firestore-v2.ts --dry-run` e `--apply` sui dati reali.
- **Single-layer offline**: usare esclusivamente Firestore `persistentLocalCache` nativo. Vietato reintrodurre cache IndexedDB custom o code di sincronizzazione parallele che generano split-brain con Firestore.
- **Integrità scritture e query**:
  - Vietato eseguire scritture (`updateDoc` / `setDoc`) dentro funzioni di lettura (`get*`).
  - Nei sanitizer di oggetti Firestore (es. `removeUndefinedFields`), preservare sempre intatti `FieldValue` (`serverTimestamp`, `increment`, `arrayUnion`, `arrayRemove`), `Timestamp` e `Date`.
  - Quando `productQuantity <= 0`, applicare sempre `buildZeroQuantityResetPatch()` (azzera quantità, tutte le scadenze e i flag `isFrozen`, `productFrozenAt`, `isOpened`, `productOpenedAt`, `originalExpiryDateBeforeFreeze`).
  - Gestire date `YYYY-MM-DD` solo tramite `lib/domain/dates.ts` (parsing a mezzogiorno locale; mai `new Date("YYYY-MM-DD")` UTC né `toISOString().split("T")[0]`). Usare `diffCalendarDays` (immune a DST), `addMonthsClamped` e `getIsoWeekInfo` (anno del giovedì ISO).
  - Filtrare sempre le query `shoppingListItems` per `listItemPantryId`.
  - Usare `limitToLast(50)` per la cronologia chat (mai `orderBy asc + limit(50)`), `getDoc` per letture puntuali, e `writeBatch` (chunk ≤450 operazioni) o `runTransaction` per scritture multi-documento correlate.

## 4. AI Genkit, Voce Live & Sicurezza Dietetica
- **Resilienza unificata**: tutti i flussi Genkit devono passare da `safeAiGenerate` (retry su `429`/5xx/timeout, `AbortSignal.timeout`, `maxOutputTokens`, skip retry se primario === fallback).
- **Configurazione Gemini 3 / `@genkit-ai/google-genai@1.39+`**: usare `output: { format: "json" }` (**mai** `config.responseMimeType`, sovrascritto dall'SDK a `undefined`) e `thinkingLevel: "MINIMAL"` sui modelli `gemini-3*` (**mai** `thinkingBudget: 0`).
- **Allergie & dieta**: propagare obbligatoriamente `userDietaryContext` a tutti i flussi di ricette, meal plan, Live Chef e tool MCP culinari.
- **Matching ingredienti sicuro**: proteggere i qualificatori dietetici (`Latte Intero` non deve mai matchare `Latte di soia` o `Latte senza lattosio`); vietati fallback `.includes()` grezzi.
- **Guardie input/output**: iniettare la data odierna nei prompt che producono date `YYYY-MM-DD`; validare MIME whitelist, blocco SSRF (`http:`, `https:`, `file:`) e dimensione `<= 4.5 MB` sui payload base64.
- **Zero falsi successi**: mai marcare `"applied"` una Action Card se nessuna scrittura reale è avvenuta; mai restituire `success: true` dentro un blocco `catch`.
- **Live Audio (`GeminiLiveClient`)**: sbloccare `AudioContext` sincronamente nel click/gesture handler (`primeAudio()`), azzerare `src.onended = null` prima di `src.stop()`, tracciare `serverTurnActive` per evitare mutismo dopo barge-in, inviare audio con `realtimeInput.audio` (non `mediaChunks`) e chiudere ogni `AudioContext` temporaneo.

## 5. Server MCP
- **Unica sorgente canonica**: tutta la logica MCP risiede in `lib/mcp/` ed è condivisa da `/api/mcp` e `scripts/mcp-stdio.ts` (vietato duplicare tool in script paralleli).
- **Schema canonico**: scrivere solo Firestore `Timestamp` e nomi campo conformi a `types/firestore/*` (mai stringhe ISO o campi inventati).
- **Autorizzazione**: verificare sempre `user.pantryIds.includes(pantryId)` e ownership del documento target; vietato fare fallback al primo utente del DB se manca il token.
- **Errori tool**: restituire gli errori di esecuzione come `{ result: { isError: true, content: [{ type: "text", text }] } }`.

## 6. Igiene Repo, Git & Quality Gate
- **Repo pulito**: non tracciare asset generati o pesanti (`brag-output/`, `performance-data/*.csv`, symlink locali verso cartelle utente).
- **Divieto assoluto di auto-sync**: mai eseguire `git commit` o `git push` senza comando esplicito dell'utente.
- **Quality gate obbligatori** prima di dichiarare conclusa una modifica backend:
  - `npm run typecheck` (0 errori)
  - `npm run lint` (0 errori)
  - `npm test` (tutti i test `tests/*.test.ts` verdi)
  - `npm run genkit:test` (12/12 flussi verdi)
  - Aggiornare `docs/ai/HISTORY.md` (e `CHANGELOG.md` per fix/feature utente).
