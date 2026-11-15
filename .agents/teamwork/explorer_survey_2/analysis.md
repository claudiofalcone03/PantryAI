# PantryAI — Backend Architecture, Data Flow, AI & Features Survey

**Surveyor**: Explorer 2 (Backend, Data Flow & Features Explorer)  
**Date**: 2026-11-10  
**Scope**: Server routes, database models, offline caching, AI integration (Genkit & Gemini Live), MCP server, and core business feature workflows.

---

## 1. Executive Architecture Summary

PantryAI is built as a progressive, offline-first food management system utilizing:
- **Framework & Runtime**: Next.js 16.2.6 (App Router), React 19.2.4, TypeScript 5, Node.js 20+.
- **Database & Persistence**: Cloud Firestore (standard mode, database `(default)`, location `nam5`) accessed via Firebase Client SDK (v12.13.0) with multi-tab persistent cache (`persistentLocalCache` + `persistentMultipleTabManager`) and Firebase Admin SDK (v14.1.0) on server routes.
- **Client Offline Storage & Sync**: IndexedDB (`PantryAIOfflineDB`) for client caching and queued offline mutations (`mutationsQueue`), coordinated by `SyncManager`.
- **AI Stack**: Google Genkit v1.39 (`@genkit-ai/google-genai` + `genkit`) orchestrating 10 typed flows. Primary model: `gemini-3.1-flash-lite`, with automatic runtime fallback on 503/high-demand to `gemini-3.8-flash`. Direct WebSocket bidirectional live audio streaming via `gemini-3.8-live` (`GeminiLiveClient`).
- **MCP Server**: Full Model Context Protocol (MCP) server running both as an HTTP endpoint (`/api/mcp`) supporting JSON-RPC 2.0 with Bearer token authentication against user profiles, and as a CLI stdio server (`scripts/mcp-server.mjs`).
- **Push Notifications & Cron**: Firebase Cloud Messaging (FCM) multicast for automated expiry warnings via `/api/cron/check-expirations` and `/api/notifications/test`.
- **External Data**: Open Food Facts API integration for barcode resolution and Agribalyse CO2 carbon footprint calculation.

---

## 2. Storage & Database Architecture

### 2.1 Database Configuration & Access Modes

| Layer | Library | Configuration File | Notes |
|---|---|---|---|
| **Client Firestore** | `firebase/firestore` (12.13.0) | `lib/firebase.ts` | Configured with `persistentLocalCache({ tabManager: persistentMultipleTabManager() })` for zero-latency local-first reads. |
| **Server / Admin Firestore** | `firebase-admin/firestore` (14.1.0) | `lib/firebase-admin.ts` | Singleton Admin SDK. Supports `FIREBASE_SERVICE_ACCOUNT_KEY` (JSON string), `FIREBASE_CLIENT_EMAIL` + `FIREBASE_PRIVATE_KEY` (env vars), or ADC / projectId fallback. |
| **Client IndexedDB** | Native `indexedDB` | `lib/offline/indexedDb.ts` | Database: `PantryAIOfflineDB` v1. Object stores: `cachedProducts`, `cachedShoppingItems`, `mutationsQueue`. |
| **Security Rules** | Cloud Firestore Rules v2 | `firestoreCLI/firestore.rules` | 345 lines of production-grade RBAC rules enforcing pantry membership, document invariants, atomic memory validation, and invite-code joining. |

### 2.2 Firestore Collections & Document Schemas

```
Cloud Firestore
├── /users/{userId}
│   ├── /recipes/{recipeId}                   [Personal recipes]
│   ├── /mealPlans/{weekId}                   [Weekly meal plans (e.g. "2026-W41")]
│   ├── /pantryChats/{pantryId}/messages/{msgId} [Chat logs & proposed actions]
│   └── /memoryFacts/{factId}                 [Atomic AI memories / principles]
├── /pantries/{pantryId}
│   ├── /sharedRecipes/{recipeId}             [Recipes shared with the pantry]
│   └── /history/{logId}                      [Audit log of consumed/rescued/wasted items]
├── /products/{productId}                     [Inventory products across all pantries]
└── /shoppingListItems/{itemId}               [Shopping list items across all pantries]
```

#### Detailed Schema Specifications:

1. **`users/{userId}` (`UserProfile`)** — defined in `types/firestore/userProfileType.ts`:
   - `userId`: string (matches Firebase Auth UID)
   - `userEmail`: string
   - `userProfileName`?: string
   - `userProfilePhotoURL`?: string
   - `userProfilePantryIds`?: string[] (pantries user belongs to)
   - `userProfileCurrentPantryId`?: string | null (active pantry ID)
   - `mcpToken`?: string | null (Bearer token for MCP Antigravity integration, e.g. `pantry_mcp_<uuid><rand>`)
   - `mcpTokenCreatedAt`?: Timestamp | null
   - `fcmTokens`?: string[] | null (FCM device registration tokens)
   - `notificationPreferences`?: `UserNotificationPreferences` (`enabled`, `notifyOnExpiryDays`, `notifyOpenedProducts`, `notifyLowStock`, `preferredHour`)
   - `userProfileNavTabs`?: string[] | null (Mobile navigation ordering)
   - `userProfileDesktopNavTabs`?: string[] | null (Desktop navigation ordering)
   - `foodWasteTelemetryEnabled`?: boolean | null (default true)
   - `inventorySortCriteria`?: `SortCriteria` ("none" | "az" | "za" | "expiry_asc" | "expiry_desc" | "qty_desc" | "qty_asc" | "newest")
   - `dietaryPreferences`?: `UserDietaryPreferences` (Regime e.g. mediterranean, celiac, vegan; allergies; notes)
   - `memoryFactsCount`?: number | null

2. **`users/{userId}/memoryFacts/{factId}` (`AtomicMemoryPrinciple`)** — defined in `types/firestore/userMemoryType.ts`:
   - `id`: string
   - `text`: string (1-1000 chars, e.g. "Non gradisce l'aglio crudo")
   - `category`: `"diet" | "taste_dislike" | "taste_preference" | "cooking_habit" | "household" | "other"`
   - `source`: `"learned" | "user"`
   - `isActive`: boolean
   - `createdAt`?: Timestamp
   - `updatedAt`?: Timestamp

3. **`pantries/{pantryId}` (`Pantry`)** — defined in `types/firestore/pantryType.ts`:
   - `pantryId`: string
   - `pantryName`: string (1-100 chars)
   - `pantryOwnerId`: string (UID of creator/owner)
   - `pantryCreatedAt`: Timestamp
   - `pantryUpdatedAt`?: Timestamp
   - `pantryInviteCode`?: string (6 uppercase alphanumeric characters)
   - `pantryCategories`?: string[] (Default: Latticini, Carne, Pesce, Frutta, Verdura, Bevande, Dolci, Snack, Pasta, Surgelati, Altro)
   - `pantryCategoryIcons`?: Record<string, string> (custom emoji mapping)
   - `pantryMembers`?: `PantryMember[]` (`[{ memberId, memberRole: "owner"|"editor", memberJoinedAtPantry, memberName }]`)

4. **`products/{productId}` (`Product`)** — defined in `types/firestore/productType.ts`:
   - `productId`: string
   - `productName`: string (1-200 chars)
   - `productCategory`?: string
   - `productQuantity`: number
   - `productUnitOfMeasure`?: string (pz, kg, g, l, ml, etc.)
   - `expiryDateProduct`?: Timestamp | null (printed packaging expiry)
   - `productBarcode`?: string | null
   - `productOpenedAt`?: Timestamp | null
   - `productOpenedExpiryAt`?: Timestamp | null (calculated based on shelfLifeDays)
   - `shelfLifeDays`?: number | null (post-opening lifespan in days)
   - `isFrozen`?: boolean | null
   - `productFrozenAt`?: Timestamp | null
   - `productFrozenExpiryAt`?: Timestamp | null
   - `originalExpiryDateBeforeFreeze`?: Timestamp | null
   - `frozenMonthsDuration`?: number | null (default 3)
   - `addToShoppingList`: boolean (cart toggle state)
   - `productPantryId`: string (foreign key to pantry)
   - `productShoppingListItemId`?: string | null (link to shopping list item)
   - `carbonFootprint`?: number | null (quantity * Agribalyse CO2)
   - `productIcon`?: string | null (food emoji / icon identifier)
   - `productCreatedAt`: Timestamp
   - `productUpdatedAt`?: Timestamp

5. **`shoppingListItems/{itemId}` (`ShoppingListItem`)** — defined in `types/firestore/shoppingListItemType.ts`:
   - `listItemId`: string
   - `listItemPantryId`: string
   - `listItemName`: string
   - `listItemProductId`?: string (direct reference to corresponding pantry Product)
   - `listItemStatus`: `"toBuy" | "reserved" | "purchased"`
   - `listItemReservedBy`?: string
   - `listItemReservedAt`?: Timestamp | null
   - `listItemPurchasedBy`?: string
   - `listItemPurchasedAt`?: Timestamp | null
   - `listItemNote`?: string
   - `listItemCreatedAt`: Timestamp
   - `listItemUpdatedAt`?: Timestamp

6. **`pantries/{pantryId}/history/{logId}` (`ProductHistoryLog`)** — defined in `types/firestore/productHistoryType.ts`:
   - `logId`: string
   - `pantryId`: string
   - `productId`?: string
   - `productName`: string
   - `productCategory`?: string
   - `quantityHistory`: number
   - `resolvedAt`: Timestamp
   - `resolution`: `'consumed' | 'rescued' | 'wasted'`
   - `carbonFootprint`?: number | null

7. **`users/{userId}/mealPlans/{weekId}` (`WeeklyMealPlan`)** — defined in `types/firestore/mealPlanType.ts`:
   - `weekId`: string (ISO week format, e.g. "2026-W41")
   - `userId`: string
   - `startDate`: string (YYYY-MM-DD Monday)
   - `endDate`: string (YYYY-MM-DD Sunday)
   - `days`: Record<string, `DayMealPlan`> (keyed by YYYY-MM-DD)
     - `date`: string
     - `dayName`: string (Lunedì, Martedì...)
     - `slots`: `{ colazione, pranzo, merenda, cena }` containing `MealSlotItem` (`slotId`, `slotType`, `recipeId`, `recipeTitle`, `recipeIsAntiWaste`, `recipePrepTimeMinutes`, `servings`, `ingredients`, `notes`, `instructions`, `isCooked`)

8. **`users/{userId}/recipes/{recipeId}` & `pantries/{pantryId}/sharedRecipes/{recipeId}` (`Recipe`)** — defined in `types/firestore/recipeType.ts`:
   - `recipeId`: string
   - `recipeTitle`: string (1-200 chars)
   - `recipeDescription`?: string
   - `recipeIngredients`: `{ name: string; quantity?: string; inPantry?: boolean }[]`
   - `recipeInstructions`: string[]
   - `recipePrepTimeMinutes`?: number | null
   - `recipeServings`?: number | null
   - `recipeDifficulty`?: "facile" | "media" | "difficile" | null
   - `recipeAuthorUid`: string
   - `recipeAuthorName`?: string
   - `recipeSharedWithPantryId`?: string | null
   - `recipeIsAntiWaste`?: boolean
   - `appliedDietaryRegime`?: string | null
   - `appliedMemoryPrinciples`?: string[] | null (atomic principles respected by AI)
   - `recipeCreatedAt`?: Timestamp
   - `recipeUpdatedAt`?: Timestamp

---

## 3. Offline Architecture & Synchronization

Implemented in `lib/offline/indexedDb.ts` and `lib/offline/syncManager.ts`:

```
Offline Client (Browser)
   │
   ├── IndexedDB: "PantryAIOfflineDB"
   │     ├── cachedProducts [index: productPantryId]
   │     ├── cachedShoppingItems [index: listItemPantryId]
   │     └── mutationsQueue [autoIncrement id]
   │
   └── SyncManager
         ├── Enqueues mutations on network failure or navigator.onLine == false
         ├── Listens to 'online' event & executes replay sequentially
         ├── Supported Mutations:
         │     CONSUME_PRODUCT, OPEN_PRODUCT, UPDATE_PRODUCT_QTY,
         │     SET_SHOPPING_STATUS, UPDATE_SHOPPING_NOTE, ADD_SHOPPING_ITEM,
         │     DELETE_SHOPPING_ITEM, DELETE_PRODUCT, FREEZE_PRODUCT, UNFREEZE_PRODUCT
         └── Event Dispatcher: emits 'shopping-list-updated', 'inventory-updated'
```

---

## 4. AI & Genkit Architecture

### 4.1 Genkit Setup (`lib/genkit/flows.ts`, `lib/genkit/genkit.ts`)
- **Initialization**: `genkit({ plugins: [googleAI(...)], model: googleAI.model(geminiModel) })`
- **Primary Model**: `process.env.GEMINI_MODEL || "gemini-3.1-flash-lite"`
- **Fallback Engine (`safeAiGenerate`)**: Catches HTTP 503 / `UNAVAILABLE` / `"high demand"` errors and automatically retries using `gemini-3.8-flash`.
- **JSON Sanitization (`extractJsonFromResponse`)**: Handles markdown fences (` ```json `), preambles, and removes trailing commas from LLM output.

### 4.2 Registered Genkit Flows Catalog (`GENKIT_FLOWS_MANIFEST`)

| Flow Name | Category | Primary Model | Inputs | Outputs & Purpose |
|---|---|---|---|---|
| `analyzeImageProductsFlow` | Vision | `gemini-3.1-flash-lite` | Base64 image (max 15MB, SSRF filtered), categories | Detects up to 8 food products, performs OCR on packaging expiry dates (ISO YYYY-MM-DD), estimates shelf-life for fresh produce, provides confidence rating. |
| `voiceDictationParserFlow` | Voice | `gemini-3.1-flash-lite` | Base64 audio (WebM/MP4, max 15MB), existing products snapshot | Transcribes speech and parses intent into structured actions (open, freeze, consume, restock, buy) with fuzzy deduplication against inventory. |
| `pantryCopilotFlow` | Chat | `gemini-3.1-flash-lite` | User message, conversation history, pantry snapshot, expiring items, dietary preferences | Assistant generating Markdown reply + structured `proposedActions` (Action Cards: `add_product`, `update_quantity`, `consume_product`, `open_product`, `freeze_product`, `unfreeze_product`, `add_to_shopping_list`) with deduplication against existing items. |
| `recipeChatbotFlow` | Chat | `gemini-3.1-flash-lite` | User culinary question, history, available ingredients, dietary context | Interactive Chef AI providing gastronomic recommendations and recipes. |
| `recipeExpirationFlow` | Recipes | `gemini-3.1-flash-lite` | Imminent expiring products list with quantities, dietary context | Crafts creative zero-waste recipes prioritizing items closest to expiration. |
| `recipeFromIngredientsFlow` | Recipes | `gemini-3.1-flash-lite` | Explicitly selected ingredients from pantry | Generates recipes strictly utilizing selected inventory items. |
| `antiWasteWeeklyPlanFlow` | Planning | `gemini-3.1-flash-lite` | 7-day date list, expiring products, available inventory | Plans a 7-day x 4-meal schedule (`colazione`, `pranzo`, `merenda`, `cena`) scheduling expiring items on Mon-Wed. |
| `singleMealSuggestionFlow` | Planning | `gemini-3.1-flash-lite` | Slot type (lunch/dinner), day, expiring items | Recommends a targeted meal for a specific slot. |
| `extractStructuredRecipeFlow`| Recipes | `gemini-3.1-flash-lite` | Unstructured chat/markdown recipe text | Normalizes free-form text into a structured JSON `Recipe` schema with parsed ingredients, quantities, steps, and preparation time. |
| `detectMemoryPrinciplesFlow` | Chat | `gemini-3.1-flash-lite` | User chat message, existing known principles | Autonomously detects long-term personal facts (taste dislikes, preferences, diets, cooking habits, household size) and formats them into atomic principles. |

### 4.3 Real-Time Voice Streaming (`lib/audio/geminiLiveClient.ts`)
- **Protocol**: Direct bidirectional WebSocket connection to Google AI Studio Live API:
  `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContent?key=...`
- **Model**: `gemini-3.8-live` (or `gemini-2.5-flash-native-audio`).
- **Features**: Full-Duplex audio streaming, Acoustic Echo Guard (`chefSpokenUtterances`), instant Barge-in (user speech cancels active playback sources on Web Audio timeline), audio level monitoring for UI soundwave animations (`onAudioLevel`), and real-time interim speech recognition.

---

## 5. Model Context Protocol (MCP) Integration

PantryAI implements a complete MCP server exposed via two channels:

### 5.1 Remote HTTP MCP Endpoint (`/api/mcp`)
- **File**: `app/api/mcp/route.ts`
- **Protocol**: JSON-RPC 2.0 (Streamable HTTP / SSE-ready)
- **Auth**: Bearer token verified against `users/{userId}.mcpToken` (`lib/mcp/auth.ts`). Users generate or rotate tokens in `/profilo`.
- **Supported Methods**:
  - `initialize`: Handshake, returns server capabilities, instructions, user identity, and active pantry.
  - `ping`: Liveness check.
  - `tools/list`: Returns all registered tools and JSON schemas.
  - `tools/call`: Executes specified tool and returns formatted text result.
  - `prompts/list`: Predefined prompts (`pantry_audit`, `meal_plan_from_pantry`).
  - `resources/list`: Resources (`pantry://current/inventory`, `pantry://current/shopping-list`).

### 5.2 Local Stdio MCP Server (`scripts/mcp-server.mjs`)
- Runs with `@modelcontextprotocol/sdk/server/index.js` over `StdioServerTransport` for local integration with Antigravity / Claude Desktop. Reads token from `PANTRY_MCP_TOKEN`.

### 5.3 MCP Tools Registry (`lib/mcp/tools.ts`)

| Tool Name | Scope | Description |
|---|---|---|
| `pantry_get_summary` | Inventory | Summarizes pantry: total items, 3-day and 7-day expiring counts, out-of-stock items, shopping items. |
| `pantry_list_items` | Inventory | Lists and filters inventory items by query, category, expiration days, opened status, frozen status. |
| `pantry_add_item` | Inventory | Adds or restocks an item with quantity, unit, category, packaging expiry, shelf-life, and icon. |
| `pantry_update_item` | Inventory | Modifies quantity, category, unit, or expiry date of an existing product. |
| `pantry_open_item` | Expiration | Marks item as opened, automatically computing `productOpenedExpiryAt` based on shelf-life days. |
| `pantry_freeze_item` | Expiration | Moves item to freezer, preserving original expiry and calculating freezer expiry (default 3 months). |
| `pantry_unfreeze_item`| Expiration | Thaws item with choice of immediate consumption (e.g. 48h shelf life) or restoring original expiry. |
| `pantry_consume_item` | Consumption | Decrements/deletes item and records history log (`consumed`, `rescued`, or `wasted`). |
| `pantry_delete_item` | Inventory | Hard-deletes a product from the pantry. |
| `shopping_list_get` | Shopping List | Retrieves shopping list categorized by `toBuy`, `reserved`, and `purchased`. |
| `shopping_list_add` | Shopping List | Adds item to shopping list with bidirectional correlation to inventory product card. |
| `shopping_list_set_status` | Shopping List | Sets item status (`toBuy`, `reserved`, `purchased`) with member attribution. |
| `shopping_list_checkout` | Shopping List | Bulk checkouts purchased items and restocks pantry inventory. |
| `shopping_list_remove` | Shopping List | Removes item from shopping list and deactivates cart flag on inventory card. |
| `recipes_suggest_anti_waste`| Recipes | Calls `recipeExpirationFlow` to generate anti-waste recipes from expiring items. |
| `recipes_chat` | Chat | Prompts Chef AI with questions and pantry stock. |
| `history_get_summary` | Waste Tracking | Aggregates consumed vs rescued vs wasted statistics and carbon footprint savings. |
| `pantry_list_pantries` | Pantries | Lists all pantries the authenticated user belongs to. |
| `pantry_manage_categories` | Pantry Settings| Updates custom categories and emoji associations for a pantry. |

---

## 6. Core Feature Workflows & Data Flows

### 6.1 Pantry Inventory & Expiration Tracking

```
[Product Inflow] (Manual Add / Barcode / Vision / Voice / Shopping Checkout)
       │
       ▼
 [Product Document: /products/{productId}]
       ├── packagingExpiry: Timestamp
       ├── productOpenedAt / shelfLifeDays ──► productOpenedExpiryAt
       └── isFrozen / frozenMonthsDuration ──► productFrozenExpiryAt
       │
       ▼
 [Effective Expiry Computation: getEffectiveExpiryDate(prod)]
       ├── If isFrozen == true: productFrozenExpiryAt (or frozenAt + months)
       └── If not frozen: min(productOpenedExpiryAt, expiryDateProduct)
       │
       ▼
 [Daily Cron: /api/cron/check-expirations]
       ├── Query users with fcmTokens & notifications enabled
       ├── Filter products with effective expiry <= notifyOnExpiryDays (default 2)
       └── Send Web Push Multicast via Firebase Admin Messaging
```

### 6.2 Waste Telemetry & Consumption Classification (`consumeProduct`)
When an item is consumed via the UI, Voice, Copilot, or MCP:
1. Remaining quantity is calculated (`remainingQty = max(0, currentQty - quantityToConsume)`).
2. If `remainingQty <= 0`, product document is removed; otherwise updated.
3. Telemetry logic in `lib/firestore/products.ts` (lines 297–320):
   - If user resolution is `'consumed'`, the effective expiry date is evaluated.
   - If `diffDays <= 3 && diffDays >= 0` (product was within 3 days of expiring), resolution is automatically upgraded to **`'rescued'`**!
   - If user explicitly marked it as thrown out, resolution is **`'wasted'`**.
4. Log is written to `pantries/{pantryId}/history/{logId}` with quantity, resolution, and carbon footprint.

### 6.3 Shopping List & Inventory Bi-Directional Binding

```
User adds item to Shopping List ("Latte")
       │
       ▼
 findPantryMatch("Latte", existingProducts)  [NLP: singularize, stop words, noise removal]
       ├── MATCH FOUND:
       │     └── update existing product: { addToShoppingList: true, productShoppingListItemId: item.id }
       └── NO MATCH:
             ├── create new Product: { productName: "Latte", productQuantity: 0, addToShoppingList: true }
             └── create ShoppingListItem: { listItemName: "Latte", listItemProductId: prod.id, status: "toBuy" }
```
When an item is marked `purchased` and checked out, or deleted from the shopping list, `addToShoppingList` is toggled back to `false` and the product quantity in inventory is updated.

### 6.4 Weekly Meal Planner Flow
- Week ID is strictly calculated as ISO week (`getWeekInfo()`, e.g. `2026-W41`).
- Saved in `users/{userId}/mealPlans/{weekId}`.
- Genkit flow `antiWasteWeeklyPlanFlow` inspects products expiring in <= 3 days and schedules them into Monday, Tuesday, or Wednesday meal slots with `recipeIsAntiWaste: true`.
- In-slot ingredients can be checked against pantry inventory (`inPantry: boolean`) via `ingredientMatcher.ts`. Missing ingredients can be added to the shopping list with one click (`WeeklyShoppingReviewModal`).

### 6.5 AI Memory & Long-Term User Adaptation
- Background listener in Copilot/Chat triggers `detectMemoryPrinciplesFlow` whenever the user mentions dietary constraints or cooking habits.
- The flow extracts atomic facts (e.g. `category: "taste_dislike"`, `text: "Non gradisce il coriandolo"`).
- Facts are stored in `users/{userId}/memoryFacts/{factId}` with `isActive: true`.
- Active facts are injected into future Genkit recipe, planning, and copilot prompts, ensuring consistent personalization without prompt bloat.

---

## 7. API Routes & Contracts Reference

### 7.1 `/api/mcp`
- **Method**: `GET` (handshake & status) / `POST` (JSON-RPC 2.0) / `OPTIONS` (CORS)
- **Headers**: `Authorization: Bearer <mcpToken>`
- **Request Body (`POST`)**:
  ```json
  {
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/call",
    "params": {
      "name": "pantry_get_summary",
      "arguments": { "pantry_id": "optional-id" }
    }
  }
  ```
- **Responses**: Standard JSON-RPC 2.0 `{ jsonrpc: "2.0", id: 1, result: { content: [{ type: "text", text: "..." }] } }`.

### 7.2 `/api/cron/check-expirations`
- **Method**: `GET`
- **Headers**: `Authorization: Bearer <CRON_SECRET>` (optional in dev, required if env var set)
- **Execution**: Iterates users with active FCM tokens and enabled notification preferences, computes expiring inventory across user's pantries, sends Web Push notifications via Firebase Admin SDK, and trims invalid tokens.
- **Response**: `{ success: true, processedUsers: number, timestamp: string, details: [...] }`.

### 7.3 `/api/notifications/test`
- **Method**: `POST`
- **Request Body**: `{ userId: string, title?: string, message?: string }`
- **Execution**: Sends immediate test notification to all registered FCM devices for the user and prunes defunct tokens.
- **Response**: `{ success: true, successCount: number, failureCount: number, totalDevices: number }`.

### 7.4 `/api/log-performance`
- **Method**: `POST`
- **Request Body**: `{ category: string, data: { name: string, durationMs: number, status: "success"|"error", ... } }`
- **Security**: Validates metric categories to prevent path traversal; writes to server performance logs when enabled.
- **Response**: `{ success: true }`.

---

## 8. State Management Summary

- **Local UI State**: React `useState` & `useCallback` for modals, popups, and tab navigation.
- **Global Feature State**:
  - `AssistantContext` (`context/AssistantContext.tsx`): Controls visibility of global Pantry Copilot chat and keyboard shortcut (`Cmd+J` / `Ctrl+J`).
  - `LiveChefContext` (`context/LiveChefContext.tsx`): Controls real-time multimodal audio streaming session (`GeminiLiveClient`).
- **Data Synchronization**:
  - Firestore Real-time listeners (`onSnapshot`): Used for live assistant chat messages (`lib/firestore/assistantChat.ts`).
  - Window Custom Events: `shopping-list-updated` and `inventory-updated` are dispatched to invalidate local React state without needing heavyweight external state libraries.
  - Offline Sync: `subscribeToSyncStatus` (`lib/offline/syncManager.ts`) informs UI components (`OfflineBanner`) of pending offline mutation queue size and active synchronization progress.
