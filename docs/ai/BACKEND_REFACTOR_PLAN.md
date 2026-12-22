# Piano di Fix, Hardening & Modularizzazione Backend — PantryAI (`dev-v2`)

> **Documento auto-contenuto per esecuzione in una nuova chat**  
> **Branch target**: `dev-v2` (baseline audit: commit `4a0ab1d`)  
> **Come usare questo piano**: prima di scrivere codice, leggi e rispetta la workspace rule [`.agents/rules/pantryai-backend-guardrails.md`](../../.agents/rules/pantryai-backend-guardrails.md). Esegui i moduli **in ordine da Modulo 1 a Modulo 8**, verificando i quality gate indicati alla fine. Non eseguire `git commit` o `git push` senza richiesta esplicita dell'utente.

---

## 1. Decisioni Architetturali Approvate (`/grill-me`)

Tutte le scelte strategiche seguenti sono già state approvate e non vanno ridiscusse:

1. **Client iOS futuro**: **Swift / SwiftUI nativo puro** (Firebase iOS SDK + chiamate HTTP REST JSON).
2. **Confine Firestore vs Backend Server**: **Architettura Ibrida Firebase-Native + REST `/api/v1/*`**:
   - CRUD real-time e offline direttamente su Cloud Firestore tramite Firebase Web SDK (PWA) e Firebase iOS SDK (SwiftUI), protetti da regole uniche (`firestore.rules`) e schema canonico.
   - Logica server-side, AI e operazioni privilegiate incapsulate in servizi modulari dentro `lib/server/` e `lib/genkit/`, esposte come endpoint **REST JSON `/api/v1/*`** autenticati con `Authorization: Bearer <Firebase ID Token>`, validati con Zod e con envelope uniforme:
     - Successo: `{ "ok": true, "data": ... }`
     - Errore: `{ "ok": false, "error": { "code": "...", "message": "...", "details": ... } }`
   - Le attuali Server Actions Next.js (`lib/genkit/genkit.ts`) restano sottili wrapper `"use server"` verso gli stessi servizi per retrocompatibilità totale con la PWA attuale.
3. **Offline Sync**: **Unificato su Firestore `persistentLocalCache` nativo** (rimozione dello split-brain `lib/offline/indexedDb.ts` + `lib/offline/syncManager.ts`). PWA e SwiftUI condividono lo stesso modello offline nativo di Firestore.
4. **Dati reali esistenti su Firestore**: **Da preservare** con retrocompatibilità in lettura e script di migrazione idempotente `scripts/migrate-firestore-v2.ts` (`--dry-run` / `--apply`) da eseguire **prima** del deploy delle nuove `firestore.rules`.
5. **Server MCP**: **Unica sorgente canonica in `lib/mcp/`**, esposta sia via HTTP `/api/mcp` sia tramite thin runner stdio `scripts/mcp-stdio.ts` (`tsx`), eliminando `scripts/mcp-server.cjs` (1.860 righe corrotte) e `scripts/mcp-server.mjs` (`SyntaxError`).
6. **Pulizia repo, sicurezza e test inclusi in questa fase**:
   - Upgrade `next` e `eslint-config-next` a `16.5.3`, `zod` a `^3.25.0`, `@modelcontextprotocol/sdk` all'ultima `1.x` sicura, aggiunta esplicita di `tsx` in `devDependencies`.
   - Rimozione dal tracking Git di `brag-output/` (70 MB), `.agents/skills/brag*` (16 MB), gli 8 symlink rotti verso `/Users/claudio/...`, `app/(test)/test-page/page.tsx`, `scripts/import.ts`, `performance-data/*.csv`, `lib/.DS_Store`.
   - `vercel.json` con Vercel Schedule statico per `/api/cron/check-expirations`.
   - Suite di unit test (`node:test` + `tsx`) su dominio, server helpers e protocollo MCP + suite Genkit estesa a 12/12 flussi.
7. **Fuori scope di questa fase**: redesign completo di funzionalità e interfaccia utente (PWA PC/tablet/smartphone e app SwiftUI iOS). Questa fase effettua solo gli adattamenti minimi nei file UI necessari a non rompere import rimossi o endpoint autenticati.

---

## 2. Architettura Target (PWA + SwiftUI iOS)

```mermaid
flowchart TB
    subgraph Clients["Client Multi-Piattaforma"]
        PWA["PWA Next.js (PC / Tablet / Smartphone) — Firebase Web SDK"]
        IOS["Futura App Nativa iOS (Swift / SwiftUI) — Firebase iOS SDK"]
        MCPClient["Client MCP (Antigravity / IDE)"]
    end

    subgraph Transports["Thin Transport Layer"]
        REST["REST JSON API (/api/v1/*) — Bearer Firebase ID Token + Zod"]
        SA["Next.js Server Actions (thin wrappers in lib/genkit/genkit.ts)"]
        MCPAPI["MCP HTTP (/api/mcp) & Thin Stdio (scripts/mcp-stdio.ts)"]
        SCHED["Vercel Schedule (/api/cron/check-expirations)"]
    end

    subgraph Core["Backend Modulare (lib/)"]
        SRV["lib/server/* (Auth, HTTP, Crypto, PantryAdmin, LiveToken, Notifications, McpToken)"]
        AI["lib/genkit/* (client.ts + flows/vision,voice,recipes,mealPlan,copilot)"]
        MCP["lib/mcp/* (auth.ts, resources.ts, prompts.ts + tools/*)"]
        DOM["lib/domain/* (Pure TS, 0 dipendenze: dates, expiry, ingredientMatcher, recipeParser, foodIcons)"]
    end

    subgraph Cloud["Cloud & Data"]
        FS["Cloud Firestore + Hardened Rules + Indexes"]
        GEM["Google Gemini API (3.1 / 3.8 + Ephemeral Tokens)"]
        FCM["Firebase Cloud Messaging (Web Push + APNs)"]
    end

    PWA --> FS
    IOS --> FS
    PWA --> SA
    PWA --> REST
    IOS --> REST
    MCPClient --> MCPAPI

    SA --> AI
    SA --> SRV
    REST --> SRV
    REST --> AI
    MCPAPI --> MCP
    SCHED --> SRV

    SRV --> FS
    SRV --> FCM
    SRV --> GEM
    SRV --> DOM
    AI --> DOM
    AI --> GEM
    MCP --> FS
    MCP --> AI
    MCP --> DOM
```

---

## 3. Prerequisiti, Ordine Obbligatorio di Deploy & Env Vercel

> **Ordine obbligatorio di deploy su Firebase (preservazione dati reali)**  
> Le nuove `firestore.rules` baseranno `isPantryMember()` su `pantries/{pantryId}.pantryMemberIds` e sposteranno i token MCP hashati (SHA-256) nella collection privata `mcpTokens/{tokenHash}`. **Prima** di deployare le nuove rules:
> 1. `npx tsx scripts/migrate-firestore-v2.ts --dry-run` (solo lettura, verifica riepilogo)
> 2. `npx tsx scripts/migrate-firestore-v2.ts --apply` (popola `pantryMemberIds`, migra `mcpToken` → hash SHA-256, bonifica ricette con `serverTimestamp` corrotto e prodotti a `qty <= 0`)
> 3. `firebase deploy --only firestore:rules,firestore:indexes`

**Variabili d'ambiente richieste su Vercel**:
- `FIREBASE_SERVICE_ACCOUNT_KEY` (oppure `FIREBASE_CLIENT_EMAIL` + `FIREBASE_PRIVATE_KEY` + `FIREBASE_PROJECT_ID`)
- `GEMINI_API_KEY` (solo server-side, mai più esposta ai client)
- `CRON_SECRET` (stringa casuale ≥ 32 caratteri per `/api/cron/check-expirations`)
- `GEMINI_MODEL` (opzionale, default `gemini-3.1-flash-lite`)
- `GEMINI_LIVE_MODEL` (opzionale, default `gemini-3.8-live`)

**Delega obbligatoria**: la riscrittura di `firestoreCLI/firestore.rules` va eseguita tramite il subagent specialista `firestore-rules-author`.

---

## 4. Piano di Implementazione (8 Moduli Ordinati per Dipendenza)

### Modulo 1 — Dipendenze, Configurazione, Repo Hygiene & Telemetria

Ripulisce gli 86 MB di asset bloat e file rotti, aggiorna le dipendenze vulnerabili e mette in sicurezza la telemetria.

- **[MODIFY] `package.json`**:
  - Aggiornare `"next": "16.5.3"` e `"eslint-config-next": "16.5.3"` (risolve CVE Critical `<=16.4.4`).
  - Aggiornare `"zod": "^3.25.0"` (peer di `@modelcontextprotocol/sdk`).
  - Aggiornare `"@modelcontextprotocol/sdk"` all'ultima `1.x` sicura (es. `^1.31.1` se disponibile nel range `1.x`).
  - Aggiungere `"tsx": "^4.19.2"` esplicitamente in `devDependencies`.
  - Aggiungere script:
    - `"test": "tsx --test tests/*.test.ts"`
    - `"mcp:stdio": "tsx scripts/mcp-stdio.ts"`
    - `"migrate:v2": "tsx scripts/migrate-firestore-v2.ts"`
- **[MODIFY] `next.config.ts`**:
  - `output: process.env.DOCKER_BUILD === "1" ? "standalone" : undefined` (risolve build Docker senza rompere `npm start`).
  - Spostare gli IP LAN hardcoded (`192.168.1.182`, `10.31.12.14`, `172.20.10.2`, `dark-banks-like.loca.lt`) in `process.env.ALLOWED_DEV_ORIGINS?.split(",")`, mantenendo `getLocalDevIps()`.
  - Aggiungere `webpack` `watchOptions.ignored` per `**/performance-data/**` (evita loop HMR se i log sono attivi in dev).
- **[MODIFY] `tsconfig.json`, `.gitignore`, `.dockerignore`, `.env.example`**:
  - `tsconfig.json`: sostituire `"scripts/test-gemini.ts"` in `exclude` con `"brag-output"`.
  - `.gitignore`: aggiungere `brag-output/`, `performance-data/*.csv`, `lib/.DS_Store`.
  - `.dockerignore`: escludere `brag-output`, `.agents`, `performance-data`, `docs`, `tests`.
  - `.env.example`: documentare `CRON_SECRET`, `FIREBASE_PROJECT_ID`, `FIREBASE_SERVICE_ACCOUNT_KEY`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `GEMINI_MODEL`, `GEMINI_LIVE_MODEL`, `NEXT_PUBLIC_ENABLE_PERFORMANCE_LOGS`, `ENABLE_PERFORMANCE_LOGS`, `ALLOWED_DEV_ORIGINS`.
- **[NEW] `vercel.json`**:
```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "schedules": {
    "check-expirations": {
      "schedule": "0 8 * * *",
      "timezone": "Europe/Rome",
      "path": "/api/cron/check-expirations",
      "requestMethod": "GET"
    }
  }
}
```
- **[DELETE] Pulizia bloat, route debug e symlink rotti**:
  - `brag-output/` (70 MB, 307 file)
  - `.agents/skills/brag/` e `.agents/skills/brag-slim/` (16 MB, 291 file)
  - Gli 8 symlink rotti verso `/Users/claudio/...` in `.agents/skills/` (`archify`, `archify-review`, `strix-*`)
  - `app/(test)/test-page/page.tsx` (route non autenticata con `pantryId` reale hardcoded `cHQgPil0u8NjKKGUbN74`)
  - `scripts/import.ts` (path personale hardcoded `/Users/claudio/Downloads/...`)
  - `performance-data/*.csv` e `lib/.DS_Store` (rimozione dal tracking Git)
- **[MODIFY] `lib/performance-logger.ts`, `lib/performance-logger.client.ts`, `app/api/log-performance/route.ts`**:
  - Generare `timestamp` solo lato server (`new Date().toISOString()`) e passarlo in `sanitizeCsvValue` (chiude bypass CSV injection).
  - Sostituire `fs.access` + `fs.writeFile` con apertura atomica `fs.open(filePath, "wx")` per creazione header CSV (chiude race TOCTOU).
  - Clonare `data` invece di mutare `data.additionalInfo` in-place su `lib/performance-logger.client.ts`.
  - In `app/api/log-performance/route.ts`: richiedere Firebase Bearer Token se `NODE_ENV === "production"` e il logging è abilitato.

---

### Modulo 2 — Pure Domain Layer (`lib/domain/`, 0 dipendenze Firebase/Next/React)

Tutta la logica di business pura estratta in `lib/domain/`, 100% riutilizzabile da PWA, `/api/v1/*`, Cron, Server MCP e unit test. I vecchi moduli (`lib/utils/*`, `lib/recipes/*`, `lib/firestore/pantries.ts`) re-esportano da `lib/domain/` per retrocompatibilità.

- **[NEW] `lib/domain/dates.ts`**:
  - `toValidDate(val: unknown): Date | null`: supporta `Date`, Firestore `Timestamp` (client & admin con `.toDate()`), plain object `{ seconds, nanoseconds }` / `{ _seconds, _nanoseconds }`, stringhe `YYYY-MM-DD` (parsate a **mezzogiorno locale** `new Date(y, m - 1, d, 12, 0, 0)` per evitare shift UTC+1/+2), ISO datetime ed epoch ms.
  - `formatLocalISODate(date: Date): string`: usa getter locali (mai `.toISOString().split("T")[0]`).
  - `diffCalendarDays(targetDate: Date, fromDate?: Date): number`: differenza in giorni di calendario calcolata in UTC-midnight sui componenti locali (`Math.round`), immune al bug DST autunnale (`25h -> Math.ceil = 2`).
  - `addMonthsClamped(baseDate: Date, months: number): Date`: evita overflow fine mese (`31 gen + 1m → 28/29 feb`, non `3 mar`).
  - `getIsoWeekInfo(baseDate?: Date)`: calcola `weekId` usando l'anno del **giovedì ISO** (`target.getFullYear()`, risolve la collisione `2025-W01` a fine dicembre).
- **[NEW] `lib/domain/expiry.ts`**:
  - `getEffectiveExpiryDate(product)`: ritorna `null` se `(product.productQuantity ?? 0) <= 0`; se `isFrozen`, usa `productFrozenExpiryAt` o fallback `addMonthsClamped(productFrozenAt, frozenMonthsDuration || 3)`; altrimenti `min(productOpenedExpiryAt, expiryDateProduct)`.
  - `classifyConsumptionResolution(product, requestedResolution, now?)`: ritorna `"rescued"` solo se `requestedResolution === "consumed"` e `diffDays >= 0 && diffDays <= 3` (mai su prodotti già scaduti).
  - `buildZeroQuantityResetPatch()`: patch canonica che azzera `productQuantity: 0`, `expiryDateProduct: null`, `productOpenedAt: null`, `productOpenedExpiryAt: null`, `isOpened: false`, `isFrozen: false`, `productFrozenAt: null`, `productFrozenExpiryAt: null`, `originalExpiryDateBeforeFreeze: null`.
- **[NEW] `lib/domain/ingredientMatcher.ts`** (re-export da `lib/utils/ingredientMatcher.ts`):
  - Fix `singularizeItalianWord`: preserva i singolari in `-e` (tutti i valori di `IRREGULAR_SINGULARS` come `limone`, `peperone`, `cece`, `noce`, `salmone`, `pane`, `latte`, `pesce`) evitando la mutazione in `limona`/`peperona`.
  - Regex pre-tokenizzazione per noise-phrase multi-parola (`q.b.`, `quanto basta`, `a dadini`, `a fette`, `a cubetti`, `d'`, `un'`).
  - **Sicurezza dietetica**: rimuovere qualificatori dietetici dalle noise-word (`intero`, `scremato`, `parzialmente`, `senza lattosio`, `soia`, `avena`, `mandorla`, `senza glutine`, `integrale`, `vegetale`) e penalizzare mismatch tra varianti incompatibili (`"Latte Intero"` NON deve matchare `"Latte di soia"` o `"Latte senza lattosio"`).
- **[NEW] `lib/domain/recipeParser.ts`** (re-export da `lib/recipes/recipeParser.ts`):
  - Lookahead `(?=\s|$)` sulle unità (`"1 limone"` → `{ name: "Limone", quantity: "1" }`, non `"Imone" / "1 l"`).
  - Split elenchi su `/(?<!\d),(?!\d)/` per preservare decimali italiani (`"1,5 kg di patate"`).
  - Cambio sezione solo su header brevi non numerati (non troncare `"2. Unisci tutti gli ingredienti secchi"`).
  - Split separatori nome/dose solo su `:\s+` o `\s+-\s+` (preserva `"Olio extra-vergine"`).
- **[NEW] `lib/domain/foodIcons.ts`** (re-export da `lib/utils/foodIcons.ts`):
  - Priorità deterministica a 3 livelli: (1) frasi multi-parola `\b...\b` ordinate per lunghezza decrescente (`sacchetti gelo` → `❄️`, `snack cane` → `🦴`), (2) match esatto su singolo token, (3) match parziale/prefisso solo per chiavi di lunghezza `>= 4` (elimina `"Polpette"`/`"Torte"` → `🍵` e `"Pesto rosso"` → `🦴`). Rimozione chiavi accentate morte.
- **[NEW] `lib/domain/index.ts`**: barrel export unico.

---

### Modulo 3 — Server Infrastructure & Core Services (`lib/server/`)

Strato server-side riutilizzabile da `/api/v1/*`, Server Actions, Cron e Server MCP.

- **[MODIFY] `lib/firebase-admin.ts`**: rimuovere fallback hardcoded `"pantryai-cee9e"`, risolvere `projectId` da `FIREBASE_PROJECT_ID || NEXT_PUBLIC_FIREBASE_PROJECT_ID`.
- **[NEW] `lib/server/auth.ts`**:
  - `verifyFirebaseBearerToken(req: Request)`: verifica obbligatoria con `adminAuth.verifyIdToken(token)` in **dev e prod**, ritorna `{ uid, email, name }`.
  - `verifyFirebaseIdTokenString(token: string)`: variante per Server Actions (`getGeminiLiveConfig`).
  - `assertPantryMember(uid, pantryId)`: check su `pantryMemberIds` (con fallback retrocompatibile `pantryMembers[].memberId` pre-migrazione).
  - `assertPantryOwner(uid, pantryId)`: check `pantryOwnerId === uid`.
- **[NEW] `lib/server/http.ts`**:
  - Tipi `ApiSuccess<T>` / `ApiErrorBody` (progettati per `Codable` SwiftUI).
  - Helper `apiOk(data, status = 200)`, `apiError(status, code, message, details?)`, `parseBody(req, zodSchema)`, `withAuth(handler)`, `corsHeaders()`.
- **[NEW] `lib/server/crypto.ts`**:
  - `generateSecureInviteCode(length = 6)`: CSPRNG `crypto.randomBytes`, alfabeto leggibile `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`.
  - `generateMcpToken()`: 32 byte CSPRNG (`pantry_mcp_<64hex>`).
  - `hashMcpToken(rawToken)`: SHA-256 hex digest.
- **[NEW] `lib/server/pantryAdminService.ts`**:
  - `joinPantryByInviteCode(uid, inviteCode, displayName?)`: check limite 10 membri e duplicati, `runTransaction` atomica su `pantries/{pantryId}` (`pantryMembers` + `pantryMemberIds`) e `users/{uid}`.
  - `removeMemberAsOwner(ownerUid, pantryId, targetMemberUid)`: verifica ownership, impedisce rimozione owner, aggiorna in transazione `pantryMembers`, `pantryMemberIds` e `users/{targetMemberUid}` (anche con >10 dispense).
  - `updateMemberRoleAsOwner(ownerUid, pantryId, targetMemberUid, newRole)`: se `newRole === "owner"`, **trasferisce atomicamente anche `pantryOwnerId`** declassando l'ex owner a `"editor"`.
  - `deletePantryCascade(ownerUid, pantryId)`: rimuove riferimenti da tutti i membri e cancella in batch chunkati (≤450 ops) `products`, `shoppingListItems`, `pantries/{pantryId}/history`, `pantries/{pantryId}/sharedRecipes` e infine il doc `pantries/{pantryId}`.
- **[NEW] `lib/server/mcpTokenService.ts`**:
  - Collection privata `mcpTokens/{tokenHash}` (`{ tokenHash, userId, tokenPrefix, createdAt }`, negata ai client nelle rules).
  - `rotateMcpTokenForUser(uid)`: elimina vecchio record, genera CSPRNG, salva hash, rimuove legacy `users/{uid}.mcpToken` in chiaro, aggiorna `mcpTokenCreatedAt`/`mcpTokenPrefix`, restituisce `rawToken` **una sola volta**.
  - `revokeMcpTokenForUser(uid)` e `getMcpTokenStatus(uid)` (`{ hasToken, tokenPrefix, createdAt }`).
- **[NEW] `lib/server/liveTokenService.ts`**:
  - `createGeminiLiveSessionToken(uid)`: richiede **Ephemeral Token** (`uses: 1`, `expireTime: +30m`, `newSessionExpireTime: +2m`) tramite `POST https://generativelanguage.googleapis.com/v1alpha/auth_tokens` con `x-goog-api-key: process.env.GEMINI_API_KEY`, vincolato a `GEMINI_LIVE_MODEL || "gemini-3.8-live"`.
  - Ritorna `{ wsUrl, token, model, expiresAt }` verso `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained?access_token=<token>` (zero chiave master sul client).
- **[NEW] `lib/server/notificationService.ts`**:
  - Path icone corretto `/icon-192x192.png` (fix 404).
  - Payload dual-platform: `webpush` (PWA) + `apns` (pronto per SwiftUI iOS).
  - Cleanup automatico token FCM invalidi.
  - Cron scadenze: cache per `pantryId` nella stessa run (evita query duplicate), usa `getEffectiveExpiryDate()` e `diffCalendarDays()` (supporta freezer, aperti e scadenze corrette, etichetta `"(Scaduto)"` / `"(Oggi!)"` / `"(tra Xg)"`), rispetta `preferredHour` e `notifyLowStock`, **nessun leak di `email` o `userId` nella response JSON**.

---

### Modulo 4 — Motore AI Genkit Modularizzato (`lib/genkit/`) & `GeminiLiveClient`

Split del monolite `lib/genkit/flows.ts` (1.703 righe) in moduli coesi:

```text
lib/genkit/
├── client.ts          # Istanza Genkit ai, safeAiGenerate() unificato (12/12 flow), timeout & retry 429/5xx, config Gemini 3
├── json.ts            # extractJsonFromResponse() con searchBalanced string-aware
├── types.ts           # Tipi condivisi client-safe
├── manifest.ts        # Manifest completo 12/12 flussi con modello dinamico
├── flows/
│   ├── vision.ts      # analyzeImageProductsFlow (MIME/size guard <=4.5MB, anti-SSRF, data odierna, validazione categoria)
│   ├── voice.ts       # voiceDictationParserFlow (no .includes(), reset matchedId, match su intero inventario)
│   ├── recipes.ts     # recipeExpiration, recipeFromIngredients, recipeChatbot (history cap), extractStructuredRecipe, generateMealInstructions (+ userDietaryContext)
│   ├── mealPlan.ts    # antiWasteWeeklyPlan, singleMealSuggestion (+ userDietaryContext + maxOutputTokens)
│   └── copilot.ts     # pantryCopilot (+ add_memory_fact + Zod action validation + data odierna), memorySpecialist (no fake success), detectMemoryPrinciples
├── flows.ts           # Barrel export (compatibile con `genkit start` e import esistenti)
└── genkit.ts          # Thin `"use server"` wrappers per retrocompatibilità PWA
```

- **Fix `lib/genkit/client.ts` & `lib/genkit/json.ts`**:
  - Sostituire `config: { responseMimeType: "application/json" }` (azzerato dall'SDK `@genkit-ai/google-genai@1.39.0`) con **`output: { format: "json" }`** in tutti i flow JSON.
  - Helper `getThinkingConfig(model)`: `{ thinkingLevel: "MINIMAL" }` su `gemini-3*`, `{ thinkingBudget: 0 }` su `gemini-2.5*`.
  - `safeAiGenerate` su **12/12 flussi**: intercetta `429`/`RESOURCE_EXHAUSTED`, `500`, `503`/`UNAVAILABLE`, `504`, `high demand`, `overloaded` e timeout; salta retry se primario === fallback; impone `AbortSignal.timeout` (`25_000`ms default, `45_000`ms per piano settimanale) e `maxOutputTokens`.
  - `searchBalanced` string-aware (ignora `{}`/`[]` dentro stringhe JSON quotate rispettando `\"` e `\\`).
- **Fix flussi**:
  - `vision.ts`: MIME whitelist (`jpeg`/`png`/`webp`/`heic`), blocco schemi SSRF (`http:`/`https:`/`file:`), cap `<= 4.5 MB`, data odierna nel prompt, categoria validata contro `pantryCategories`.
  - `voice.ts`: rimozione fallback `.includes()` (solo `findPantryMatch`), reset `matchedId` se non trovato nell'inventario reale, post-matching sull'intero inventario (no `.slice(0, 50)` sul match deterministico).
  - `recipes.ts` & `mealPlan.ts`: propagazione `userDietaryContext` a `antiWasteWeeklyPlanFlow`, `singleMealSuggestionFlow`, `generateMealInstructionsFlow`; cap `history.slice(-12)` in `recipeChatbotFlow`; fix `chatWithChefAI` (no `"1 di 2 pz di Latte"`).
  - `copilot.ts`: validazione Zod su `proposedActions` (con `add_memory_fact` integrato nel copilot principale), risoluzione `productId` via `findPantryMatch` su **tutte** le azioni, data odierna nel prompt, `memorySpecialistFlow` ritorna `success: false` sul `catch` senza finte card.
  - `manifest.ts`: aggiornamento completo a **12/12** flussi (aggiunti `generateMealInstructionsFlow` e `memorySpecialistFlow`).
  - `genkit.ts`: `getGeminiLiveConfig` valida obbligatoriamente il token tramite `verifyFirebaseIdTokenString` e delega a `createGeminiLiveSessionToken`.
- **[MODIFY] `lib/audio/geminiLiveClient.ts`**:
  - Connessione tramite `{ wsUrl }` effimero (`BidiGenerateContentConstrained?access_token=...`).
  - `primeAudio()` sincrono da invocare nel gesture handler prima di qualsiasi `await` (iOS Safari).
  - Fix `disconnect()` + `stopPlaybackNodes()` (`src.onended = null` prima di `src.stop()`, stato finale `"disconnected"` garantito).
  - Fix barge-in & Echo Guard: traccia `serverTurnActive` (`true` su `modelTurn`, `false` su `turnComplete`); applica `isAcousticEcho` su `SpeechRecognition`; disabilita `webkitSpeechRecognition` su iOS/mobile con circuit breaker + backoff su `onerror`.
  - Migrazione da `realtimeInput.mediaChunks` deprecato a `realtimeInput: { audio: { mimeType, data } }`, lock `isConnecting`, gestione `msg.goAway` e deduplica `updateStatus`.

---

### Modulo 5 — Firestore Data Layer, Unificazione Offline Nativo, Rules & Migrazione

- **[MODIFY] Types (`types/firestore/`)**:
  - `pantryType.ts`: aggiungere `pantryMemberIds?: string[]`.
  - `productType.ts`: aggiungere `isOpened?: boolean | null`.
  - `userProfileType.ts`: `@deprecated` su `mcpToken`, aggiungere `mcpTokenPrefix?: string | null`.
- **[MODIFY] Moduli `lib/firestore/*`**:
  - `products.ts`: rimozione write-on-GET da `getProductsByPantry()`; uso `buildZeroQuantityResetPatch()` a `qty <= 0`; `deleteProduct(productId, pantryId?)` scollega voci spesa in `writeBatch`; `freezeProduct`, `unfreezeProduct` (fix prodotto scongelato segnato subito scaduto aggiorando/pulendo `expiryDateProduct` e `productFrozenAt`/`originalExpiryDateBeforeFreeze`), `openProduct`, `consumeProduct` (`?? 0`, guard `<= 0`, porta a `qty: 0` + reset + log storico) via `runTransaction`; `getExpiringProductsByPantry` con `getEffectiveExpiryDate()` e `preloadedProducts?`; `autoAssignIconsToPantryProducts` con `writeBatch` (chunk 450) e no-loop su `"🍽️"`.
  - `shoppingList.ts`: filtro `where("listItemPantryId", "==", product.productPantryId)` sulle query duplicati/orfani; check esistenza `Product` prima di `batch.update` + chunking ≤450 ops in `deleteCompletedShoppingListItems`/`clearAllShoppingListItems`; pulizia `listItemReservedBy/At`/`PurchasedBy/At` al reset `"toBuy"`; `addRawItemToShoppingList` accetta `existingProducts?` + nuovo `addRawItemsBatchToShoppingList` (elimina N+1).
  - `recipes.ts`: fix `removeUndefinedFields` per preservare `FieldValue` (`"isEqual" in obj || "_methodName" in obj`), `Timestamp` e `Date`; preserva `recipeCreatedAt` sugli update; `writeBatch` atomico per personal + shared (e sanitizzazione in `toggleShareRecipe`).
  - `mealPlan.ts`: delega `getWeekInfo` a `getIsoWeekInfo`; rimosso `{ merge: true }` in `saveFullWeeklyMealPlan`; `runTransaction` in `saveMealSlot`.
  - `assistantChat.ts`: **`limitToLast(50)`** in `subscribeAssistantMessages`; `getDoc(msgDocRef)` in `updateProposedActionStatus`; chunking 450 doc in `clearAssistantChat`.
  - `userMemory.ts`: `addMemoryFact`/`deleteMemoryFact` atomici via `writeBatch`/`runTransaction` (non decrementa `memoryFactsCount` se `factId` non esiste); pre-filtro leggero in `learnMemoryFromUserMessage` per non sprecare chiamate LLM su saluti/comandi banali.
  - `pantries.ts`: `createPantry` in `writeBatch` con `pantryMemberIds: [userId]` e `generateSecureInviteCode`; `getUserPantries` con `Promise.all`; `leavePantry` rimuove anche `pantryMemberIds` (se ultimo membro/owner instrada a `deletePantry`); `joinPantryWithCode`, `removeMemberFromPantry`, `updateMemberRoleInPantry`, `deletePantry` inoltrati a `/api/v1/pantries/*` con Bearer token (stesse firme TS).
  - `userProfile.ts`: `rotateUserMcpToken`, `revokeUserMcpToken`, `getUserMcpTokenStatus` inoltrati a `/api/v1/mcp/token`.
- **[DELETE] Rimozione Split-Brain Offline**:
  - Eliminare `lib/offline/indexedDb.ts` e `lib/offline/syncManager.ts`.
  - Adattamento minimo dei 6 chiamanti:
    - `components/offline/OfflineBanner.tsx`: listener `online`/`offline` (e stato `waitForPendingWrites` Firestore), cleanup pulito `setTimeout`.
    - `app/(app)/inventario/page.tsx`, `app/(app)/lista-della-spesa/page.tsx`, `components/items/ProductListItem.tsx`, `components/items/ShoppingListItem.tsx`: rimozione `saveCached*`/`getCached*`/`enqueueOfflineMutation`, affidandosi a `persistentLocalCache` nativo con update ottimistici.
    - `app/(app)/profilo/sviluppo/page.tsx`: sostituire diagnostica `PantryAIOfflineDB` con stato cache nativa Firestore; usare `/api/v1/mcp/token` rimuovendo il path hardcoded `/Users/claudio/...`.
- **[MODIFY] `firestoreCLI/firestore.rules` (via `firestore-rules-author`) & `firestoreCLI/firestore.indexes.json`**:
  - `match /users/{userId}`: `allow read, create, update, delete: if isOwner(userId);` (immutabile `userId`, bloccata scrittura diretta di campi riservati come `mcpTokenHash`). Eliminata `isOwnerRemovingMemberFromUserDoc()`.
  - `match /mcpTokens/{tokenHash}`: `allow read, write: if false;` (solo Admin SDK).
  - `isPantryMember(pantryId)`: basata su `request.auth.uid in get(/databases/$(database)/documents/pantries/$(pantryId)).data.pantryMemberIds`.
  - `match /pantries/{pantryId}`: `allow read: if isPantryMember(pantryId);`; `allow create` richiede `pantryOwnerId == request.auth.uid` e `pantryMemberIds == [request.auth.uid]`; `allow update` per owner o `isMemberOperationalUpdate` (include `'pantryCategoryIcons'`; per leave verifica rimozione del solo `request.auth.uid`); eliminata `isJoiningViaCode()`; `allow delete` solo owner.
  - `products`, `shoppingListItems`, `pantries/{pantryId}/history`, `pantries/{pantryId}/sharedRecipes`, `users/{userId}/{recipes,mealPlans,pantryChats,memoryFacts}` allineate al nuovo `isPantryMember()`.
  - `firestore.indexes.json`: dichiarare indici compositi effettivi (`products (productPantryId, expiryDateProduct)`, `products (productPantryId, productShoppingListItemId)`, `shoppingListItems (listItemPantryId, listItemStatus)`, `shoppingListItems (listItemPantryId, listItemProductId)`).
- **[NEW] `scripts/migrate-firestore-v2.ts`**: script idempotente (`--dry-run` default / `--apply`) via Firebase Admin SDK:
  1. `/pantries/{id}`: calcola `pantryMemberIds` da `pantryMembers[].memberId` + `pantryOwnerId`.
  2. `/users/{uid}` con `mcpToken`: crea `mcpTokens/{sha256(mcpToken)}`, imposta `mcpTokenPrefix`, rimuove `mcpToken` in chiaro.
  3. `/users/{uid}/recipes/*` e `/pantries/{pId}/sharedRecipes/*`: corregge `{ _methodName: "serverTimestamp" }` in `Timestamp` valido.
  4. `/products/{id}` con `(productQuantity ?? 0) <= 0`: applica `buildZeroQuantityResetPatch()` se restano flag/scadenze residue.

---

### Modulo 6 — REST API `/api/v1/*` (PWA + SwiftUI iOS) & Hardening Route Esistenti

Tutti gli endpoint usano `withAuth` (`Authorization: Bearer <Firebase ID Token>`), validazione Zod e risposte uniformi `{ ok, data | error }`:

- **[NEW] Pantries**:
  - `POST /api/v1/pantries/join` (`{ inviteCode, displayName? }` → `{ pantryId }`)
  - `DELETE /api/v1/pantries/[pantryId]`
  - `POST /api/v1/pantries/[pantryId]/members/remove` (`{ memberId }`)
  - `PATCH /api/v1/pantries/[pantryId]/members/role` (`{ memberId, role }`)
- **[NEW] AI & Live Voice**:
  - `POST /api/v1/ai/vision`
  - `POST /api/v1/ai/voice-dictation`
  - `POST /api/v1/ai/copilot`
  - `POST /api/v1/ai/recipes` (`action: "expiration" | "ingredients" | "chat" | "extract" | "instructions"`)
  - `POST /api/v1/ai/meal-plan` (`action: "weekly" | "single"`)
  - `POST /api/v1/ai/live-token` (`{ wsUrl, token, model, expiresAt }`)
- **[NEW] MCP Token & Notifiche**:
  - `GET / POST / DELETE /api/v1/mcp/token`
  - `POST /api/v1/notifications/test` (deriva `userId` solo dal Bearer Token)
- **[MODIFY] Route esistenti e caller minimi**:
  - `app/api/notifications/test/route.ts`: delega al handler autenticato `/api/v1/notifications/test`.
  - `app/(app)/profilo/page.tsx`: invia `Authorization: Bearer ${await user.getIdToken()}` alla fetch `/api/notifications/test`.
  - `app/api/cron/check-expirations/route.ts`: **fail-closed** (`if (!cronSecret || authHeader !== "Bearer " + cronSecret) return 401`), delega a `lib/server/notificationService.ts`, risposta sintetica senza `email`/`userId`.
  - `app/(app)/ricettario/page.tsx`: chiama `primeAudio()` sincronamente prima degli `await` e passa `{ wsUrl }` da `getGeminiLiveConfig(idToken)` a `GeminiLiveClient`.

---

### Modulo 7 — Server MCP Canonico e Modularizzato (`lib/mcp/`)

```text
lib/mcp/
├── auth.ts            # Lookup su mcpTokens/{sha256(token)} (fallback legacy temporaneo pre-migrazione con warning)
├── resources.ts       # resources/list + resources/read (pantry://current/inventory, pantry://current/shopping-list)
├── prompts.ts         # prompts/list + prompts/get (pantry_audit, meal_plan_from_pantry)
└── tools/
    ├── index.ts       # Registro MCP_TOOLS + router executeMcpTool() con wrapping isError
    ├── helpers.ts     # resolvePantryId() con assert user.pantryIds, parseIsoDateSafe(), loadUserDietaryContext()
    ├── inventory.ts   # pantry_get_summary, list, get, add, update, open, freeze, unfreeze, consume, delete, export
    ├── shopping.ts    # shopping_list_get, add (fix IDOR ownership!), set_status, checkout, remove
    ├── recipes.ts     # recipes_list, get, save (schema canonico RecipeIngredient[]), delete, suggest_anti_waste, chat (+ userDietaryContext)
    ├── mealPlan.ts    # meal_plan_get_weekly, set_slot, remove_slot, clear_week
    ├── history.ts     # history_get_logs, history_get_summary
    └── pantries.ts    # pantry_list_pantries, switch_current, manage_categories
```

- **[MODIFY] `app/api/mcp/route.ts`**: implementare `resources/read` e `prompts/get`; errori tool come `{ result: { isError: true, content: [{ type: "text", text }] } }`; CORS su `GET`, `POST`, `OPTIONS`; `204` per tutte le notifiche JSON-RPC (`id === undefined && method.startsWith("notifications/")`).
- **[DELETE] `scripts/mcp-server.cjs` e `scripts/mcp-server.mjs`**.
- **[NEW] `scripts/mcp-stdio.ts`**: thin runner (~100 righe) via `tsx` che riusa al 100% `lib/mcp/` e richiede `PANTRY_MCP_TOKEN` valido (nessun fallback al primo utente del DB).

---

### Modulo 8 — Test Suite Backend & Documentazione Contratti

- **[NEW] `tests/domain.test.ts`**: `dates.ts` (UTC vs locale, DST 25h, `addMonthsClamped`, `getIsoWeekInfo` fine dicembre), `expiry.ts` (`qty <= 0`, freezer, `min(opened, package)`, `rescued` vs scaduto), `ingredientMatcher.ts` (`limone`/`limoni`, `peperone`/`peperoni`, `q.b.`, protezione `"Latte Intero"` vs `"Latte di soia"`), `recipeParser.ts` (`"1 limone"`, `"1,5 kg di patate"`, `"Olio extra-vergine"`, `"2. Unisci gli ingredienti"`), `foodIcons.ts` (`"sacchetti gelo"`, `"Polpette"`, `"Pesto rosso"`).
- **[NEW] `tests/server-helpers.test.ts`**: `crypto.ts` (SHA-256, CSPRNG invite code), `http.ts` (`parseBody`, `apiOk`/`apiError`), `performance-logger.ts` (CSV injection su tutti i campi incluso timestamp), `lib/genkit/json.ts` (`searchBalanced` string-aware).
- **[NEW] `tests/mcp-protocol.test.ts`**: `resources/read`, `prompts/get`, validazione date, `isError`, ownership check.
- **[MODIFY] `scripts/test-genkit-flows.mjs`**: aggiornato a **12/12 flussi** (aggiunti `generateMealInstructionsFlow` e `memorySpecialistFlow`, `GENKIT_FLOWS_MANIFEST.length === 12`) + guardie SSRF/MIME/size di `analyzeImageProductsFlow`, `getThinkingConfig` (Gemini 3 vs 2.5) e fallback `safeAiGenerate`.
- **[NEW] `docs/ai/API_CONTRACT.md`**: specifica completa `/api/v1/*` + schema canonico Firestore pronta per le `struct Codable` dell'app **SwiftUI iOS**.
- **[MODIFY] `docs/ai/ARCHITECTURE.md`, `docs/ai/DATA_MODELS.md`, `docs/ai/TECH_STACK.md`, `docs/ai/HISTORY.md`, `CHANGELOG.md`**.

---

## 5. Verification Plan

### Verifiche Automatiche
```bash
npm run typecheck         # 0 errori TypeScript strict
npm run lint              # 0 errori ESLint (nessuna regressione warning)
npm test                  # unit test tests/*.test.ts verdi
npm run genkit:test       # 12/12 flussi Genkit verdi
npm run build             # build produzione Webpack + Serwist verde
npm audit --omit=dev      # 0 vulnerabilità Critical su next
```

### Verifiche Manuali Post-Implementazione
1. Eseguire `npm run migrate:v2 -- --dry-run` e verificare il riepilogo, poi `--apply`, quindi deployare `firestoreCLI/firestore.rules` e `firestoreCLI/firestore.indexes.json`.
2. Verificare con `curl` che chiamate senza token restituiscano `401` su `/api/v1/notifications/test`, `/api/v1/ai/live-token`, `/api/v1/pantries/join`, `/api/v1/mcp/token`, `/api/notifications/test` e `/api/cron/check-expirations` (se `CRON_SECRET` manca o è errato).
3. Smoke test PWA (`npm run dev:https`): ciclo vita prodotto (apri/congela/scongela/consuma), offline nativo `persistentLocalCache`, salvataggio ricetta (`Timestamp` reale), rotazione token MCP + `npm run mcp:stdio`, connessione Chef Live con Ephemeral Token (nessuna `GEMINI_API_KEY` visibile nei DevTools Network).
