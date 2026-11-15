# Handoff Report: Backend, Data Flow & Features Survey

**Agent**: Explorer 2 (Backend, Data Flow & Features Explorer)  
**Date**: 2026-11-10  
**Handoff Type**: Hard (Task Complete)  
**Report Artifact**: `/Users/claudio/Documents/GitHub/PantryAI/.agents/teamwork/explorer_survey_2/analysis.md`

---

## 1. Observation

Direct observations and findings verified from the PantryAI codebase:

1. **Framework & Dependencies** (`package.json:1-43`):
   - Next.js: `16.2.6` (App Router)
   - React: `19.2.4`
   - Genkit & Google GenAI: `@genkit-ai/google-genai: ^1.39.0`, `genkit: ^1.39.0`, `genkit-cli: ^1.39.0`
   - Model Context Protocol: `@modelcontextprotocol/sdk: ^1.29.0`
   - Firebase SDKs: `firebase: ^12.13.0`, `firebase-admin: ^14.1.0`
   - PWA & Offline: `@serwist/next: ^9.5.11`, `serwist: ^9.5.11`
   - Data validation: `zod: ^3.24.2`

2. **Persistence Layer** (`lib/firebase.ts:23-36`, `lib/firebase-admin.ts:15-66`, `firestoreCLI/firestore.rules:1-345`):
   - Client Firestore initialized with `persistentLocalCache` and `persistentMultipleTabManager`.
   - Admin SDK initializes via JSON credentials or Vercel env vars (`FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`).
   - Root Firestore collections: `/users`, `/pantries`, `/products`, `/shoppingListItems`.
   - Subcollections:
     - `/users/{userId}/recipes/{recipeId}`
     - `/users/{userId}/mealPlans/{weekId}`
     - `/users/{userId}/pantryChats/{pantryId}/messages/{messageId}`
     - `/users/{userId}/memoryFacts/{factId}`
     - `/pantries/{pantryId}/sharedRecipes/{recipeId}`
     - `/pantries/{pantryId}/history/{logId}`
   - Offline IndexedDB (`lib/offline/indexedDb.ts:6-46`): DB `PantryAIOfflineDB` v1 with stores `cachedProducts`, `cachedShoppingItems`, and `mutationsQueue`.

3. **AI & Genkit Setup** (`lib/genkit/flows.ts:22-60`, `lib/genkit/manifest.ts:15-156`):
   - Model selection: `process.env.GEMINI_MODEL || "gemini-3.1-flash-lite"`.
   - Fallback mechanism (`safeAiGenerate`): Automatic fallback to `gemini-3.8-flash` on HTTP 503 or `"high demand"`.
   - 10 registered flows: `analyzeImageProductsFlow`, `voiceDictationParserFlow`, `pantryCopilotFlow`, `recipeChatbotFlow`, `recipeExpirationFlow`, `recipeFromIngredientsFlow`, `antiWasteWeeklyPlanFlow`, `singleMealSuggestionFlow`, `extractStructuredRecipeFlow`, `detectMemoryPrinciplesFlow`.
   - Real-time Audio (`lib/audio/geminiLiveClient.ts:53-100`): Direct WebSocket client to Google AI Studio Gemini Live (`gemini-3.8-live` / `gemini-2.5-flash-native-audio`), full duplex, barge-in, acoustic echo guard.

4. **Model Context Protocol (MCP)** (`app/api/mcp/route.ts:24-218`, `lib/mcp/auth.ts:16-59`, `lib/mcp/tools.ts:31-100`, `scripts/mcp-server.mjs:1-60`):
   - HTTP route `/api/mcp` handles JSON-RPC 2.0 with Bearer auth resolving `users/{userId}.mcpToken`.
   - Stdio script `scripts/mcp-server.mjs` enables CLI/desktop MCP client integration.
   - 19 tools registered including pantry summary, item lifecycle (add, update, open, freeze, unfreeze, consume, delete), shopping list management, recipe suggestions, and waste audit history.

5. **API Routes** (`app/api`):
   - `GET /api/cron/check-expirations`: Automated check for impending expirations across user pantries, sending FCM push notifications with dead-token cleanup (`AdminFieldValue.arrayRemove`).
   - `POST /api/notifications/test`: Targeted test notification per user.
   - `POST /api/log-performance`: Client telemetry ingest with path-traversal sanitization.
   - `GET/POST /api/mcp`: MCP server endpoint.

6. **Core Business Logic Mechanics**:
   - `getEffectiveExpiryDate` (`lib/firestore/pantries.ts:309-332`): Respects frozen state (`productFrozenExpiryAt` or duration fallback), or evaluates `min(productOpenedExpiryAt, expiryDateProduct)`.
   - `consumeProduct` (`lib/firestore/products.ts:267-326`): Automatically flags consumed items with <= 3 days of life as `'rescued'`; otherwise `'consumed'`. If discarded, flagged as `'wasted'`.
   - `addRawItemToShoppingList` (`lib/firestore/shoppingList.ts:294-361`): Fuzzy matches against existing inventory. If not present, creates a 0-quantity product in inventory linked bi-directionally to the shopping item (`addToShoppingList: true`).

---

## 2. Logic Chain

1. **Storage Tiering**: Observation 2 establishes that PantryAI relies on Cloud Firestore as the single source of truth, but utilizes a three-tier resilience strategy: (a) multi-tab Firestore SDK cache in memory/IndexedDB, (b) a dedicated `PantryAIOfflineDB` for offline mutations with replay (`SyncManager`), and (c) Firestore security rules enforcing RBAC, membership checks, and schema validation.
2. **AI Reliability**: Observation 3 demonstrates that AI operations rely on Google Genkit with a built-in safety net (`safeAiGenerate`) that detects 503 spikes on `gemini-3.1-flash-lite` and fails over cleanly to `gemini-3.8-flash`. Furthermore, the chat interface uses non-destructive "proposed actions" (`Action Cards`), ensuring the AI does not directly mutate user inventory without explicit client confirmation.
3. **Omni-Channel Interoperability**: Observation 4 demonstrates that PantryAI is fully agent-operable: any external AI tool or MCP client (such as Antigravity) can manage the pantry via `/api/mcp` or `scripts/mcp-server.mjs` with parity to the mobile/web UI.
4. **Data Integrity in Feature Workflows**: Observation 6 confirms that inventory and shopping list are not isolated data silos; they maintain bidirectional reference integrity (`listItemProductId` <-> `productShoppingListItemId`), preventing duplicate product entities and simplifying grocery restocking.

---

## 3. Caveats

- **External Credentials**: Full execution of AI flows and Push Notifications requires active environment variables (`GEMINI_API_KEY`, `FIREBASE_SERVICE_ACCOUNT_KEY` / `FIREBASE_CLIENT_EMAIL` + `FIREBASE_PRIVATE_KEY`, `NEXT_PUBLIC_FIREBASE_VAPID_KEY`, `CRON_SECRET`). In their absence, fallback handling and build verification dummy credentials are in place.
- **UI Component Rendering**: The frontend component presentation layer (e.g. Tailwind classes, styling details) was surveyed in terms of structure and context hooks, but UI pixel styling was left to Explorer 1 (Frontend & UI/UX Explorer).

---

## 4. Conclusion

PantryAI's backend and feature architecture is clean, modular, and exceptionally robust:
- Data modeling is strictly typed in TypeScript and backed by 345 lines of fine-grained Firestore security rules.
- Offline and local-first capabilities are implemented at multiple levels (Firestore cache, IndexedDB mutation queue, Service Worker precache).
- AI capabilities are centralized through 10 Genkit flows with automated fallback and typed Zod schemas.
- The MCP server implementation enables seamless external agent control across inventory, shopping list, recipes, and waste auditing.

All detailed technical documentation, schema definitions, and workflow diagrams have been recorded in `/Users/claudio/Documents/GitHub/PantryAI/.agents/teamwork/explorer_survey_2/analysis.md`.

---

## 5. Verification Method

To independently verify the backend architecture and contracts:

1. **Static Typing & Compilation Verification**:
   ```bash
   npm run typecheck
   ```
   *Expected outcome*: Exits with code 0 without any TypeScript compilation errors.

2. **File and Model Inspection**:
   - Inspect Firestore security rules: `view_file firestoreCLI/firestore.rules`
   - Inspect data models: `view_file types/firestore/productType.ts`, `view_file types/firestore/shoppingListItemType.ts`
   - Inspect Genkit manifest: `view_file lib/genkit/manifest.ts`
   - Inspect MCP routes: `view_file app/api/mcp/route.ts` and `view_file lib/mcp/tools.ts`
   - Inspect Cron job: `view_file app/api/cron/check-expirations/route.ts`

3. **Invalidation Conditions**:
   - Changes to Firestore security rules that alter required document attributes without updating TypeScript interfaces in `types/firestore/*`.
   - Removal or renaming of Genkit flows in `lib/genkit/flows.ts` without synchronizing `GENKIT_FLOWS_MANIFEST` in `lib/genkit/manifest.ts`.
