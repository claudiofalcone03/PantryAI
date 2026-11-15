# 🏛️ PantryAI — System Architecture & Topology

This document provides a comprehensive technical breakdown of PantryAI's architecture, subsystems, data flow, and runtime integration points.

---

## 1. High-Level System Architecture

PantryAI is engineered as an offline-first, progressive web application (PWA) with intelligent culinary and inventory orchestration:

```
┌──────────────────────────────────────────────────────────────────────────┐
│                            CLIENT LAYER (PWA)                            │
│  Next.js 16 App Router  │  React 19  │  Tailwind v4  │  Serwist Worker   │
│  AppLayoutShell (Desktop Sidebar / Mobile DownNavbar + Docked Copilot)   │
└─────────────────────────────┬────────────────────────────────────────────┘
                              │
          ┌───────────────────┼───────────────────────────┐
          │                   │                           │
          ▼                   ▼                           ▼
┌──────────────────┐ ┌──────────────────┐ ┌──────────────────────────────┐
│  DATA & OFFLINE  │ │    AI ENGINE     │ │     LIVE VOICE ENGINE        │
│ • Firestore v12  │ │ • Genkit 1.39    │ │ • GeminiLiveClient           │
│   (Persistent    │ │ • 10 Typed Flows │ │ • Bidi WebSocket             │
│    Local Cache)  │ │ • Gemini Flash   │ │ • Web Audio API (PCM 16/24k) │
│ • IndexedDB      │ │   (3.1 / 3.8)    │ │ • Acoustic Echo Guard        │
│   (Mutations)    │ │ • SSRF / DoS Safe│ │ • Instant Barge-in Detection │
│ • SyncManager    │ │ • Server Actions │ └──────────────────────────────┘
└──────────────────┘ └──────────────────┘
          │                   ▲                           ▲
          ▼                   │                           │
┌──────────────────────────────────────────────────────────────────────────┐
│                           SERVER & CLOUD LAYER                           │
│ • Next.js 16 Route Handlers: /api/mcp, /api/cron/check-expirations       │
│ • Firebase Admin v14 (FCM Push Multicast, Auth Token Validation)         │
│ • Google AI Studio / Gemini API Endpoints                                │
│ • Open Food Facts API (Barcode & Nutritional Enrichment, Agribalyse CO2) │
└──────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Layout Shell & Authentication Guard

### 2.1 Route Guarding & Onboarding (`app/(app)/AppGuard.tsx`)
All authenticated application pages are wrapped in `AppGuard`:
- **Auth State Machine**: Subscribes to Firebase Auth `onAuthStateChanged`. Unauthenticated visits immediately redirect to `/login`.
- **Profile Synchronization**: Automatically creates or refreshes the user's document in Firestore (`users/{uid}`) via `syncUserProfileData(userAuth)`.
- **Pantry Verification**:
  - Checks `userProfilePantryIds`. If empty, forces navigation to `/access-to-pantry` to prompt pantry creation or invite code redemption.
  - Resolves `userProfileCurrentPantryId`. If not set or invalid, defaults to the user's first available pantry.
- **Loading State**: Displays an animated brand loading skeleton while auth and pantry resolution take place.

### 2.2 Adaptive Layout Shell (`app/(app)/AppLayoutShell.tsx`)
The application implements an adaptive, responsive interface switching dynamically at the `768px` (`md:`) breakpoint:
- **Desktop Shell (>= 768px)**:
  - **Left Fixed Navigation**: `DesktopSidebar.tsx` displaying the active pantry, quick pantry switcher, primary routes, and profile shortcuts.
  - **Main Content Area**: Responsive fluid container with safe horizontal padding.
  - **Docked AI Copilot**: When toggled, `AssistantChatModal` docks into a right-hand split-view column (`w-[420px]` to `w-[480px]`), allowing simultaneous inventory navigation and chef conversation.
- **Mobile Shell (< 768px)**:
  - **Bottom Navigation Bar**: `DownNavbar.tsx` featuring customized primary tabs with `.pb-safe` handling for iOS home indicator bars.
  - **Floating Action Button (FAB)**: `GlobalVoiceFab.tsx` providing one-tap access to voice dictation or the Live Voice Chef.
  - **Overlay AI Copilot**: `AssistantChatModal` presents as an animated full-screen or bottom-sheet modal.

---

## 3. Firebase & Cloud Firestore Integration

### 3.1 Dual-SDK Architecture
PantryAI deliberately bifurcates Firebase into client and server instances:

1. **Client SDK (`lib/firebase.ts`)**:
   - `firebase/app`, `firebase/auth`, `firebase/firestore` (v12.13.0).
   - Configured with `persistentLocalCache({ tabManager: persistentMultipleTabManager() })`.
   - Enables instant reads from IndexedDB cache, cross-tab state synchronization, and offline tolerance.
2. **Admin SDK (`lib/firebase-admin.ts`)**:
   - `firebase-admin` (v14.1.0) configured as a server singleton.
   - Initialized via `FIREBASE_SERVICE_ACCOUNT_KEY` (JSON string) or individual credentials (`FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`), with fallback to Application Default Credentials (ADC).
   - Used exclusively in Server Actions, Route Handlers (`/api/mcp`, `/api/cron/*`), and FCM push notification dispatchers.

### 3.2 Security Rules (`firestoreCLI/firestore.rules`)
Firestore enforces 345 lines of fine-grained RBAC rules:
- Users may only read and write their own documents under `/users/{userId}`.
- Pantries under `/pantries/{pantryId}` require membership verification (`pantryMembers`).
- Products under `/products/{productId}` enforce pantry ownership and validate schema types.
- Atomic memory principles enforce length boundaries (1-1000 characters) and allowed categories.

---

## 4. AI Engine: Google Genkit & Gemini

### 4.1 Framework Setup (`lib/genkit/`)
- Powered by `genkit` `^1.39.0` and `@genkit-ai/google-genai` `^1.39.0`.
- Server actions are declared with `"use server"` in `lib/genkit/genkit.ts`.
- Model hierarchy:
  - **Primary**: `gemini-3.1-flash-lite` (default configured via `process.env.GEMINI_MODEL`).
  - **Fallback Engine (`safeAiGenerate`)**: Catches HTTP 503 / `UNAVAILABLE` / high-demand errors and automatically retries using `gemini-3.8-flash`.
  - **JSON Extractor (`extractJsonFromResponse`)**: Robust parser handling Markdown code blocks (` ```json `), preambles, and cleaning trailing commas in LLM JSON payloads.

### 4.2 The 10 Genkit AI Flows (`lib/genkit/flows.ts` & `manifest.ts`)

| Flow Identifier | Category | Input | Output / Capabilities |
|---|---|---|---|
| `analyzeImageProductsFlow` | Vision | Base64 image (max 15MB, SSRF filtered) | Identifies up to 8 food items concurrently, performs OCR on printed packaging expiry dates, estimates produce freshness, returns confidence scores. |
| `voiceDictationParserFlow` | Voice | Base64 audio (WebM/MP4, max 15MB) | Transcribes speech and parses intent into structured inventory operations (open, freeze, consume, restock, buy) with fuzzy inventory matching. |
| `pantryCopilotFlow` | Assistant | Message, history, pantry inventory, memory | Generates conversational answers + executable Action Cards (`add_product`, `update_quantity`, `consume_product`, `open_product`, `freeze_product`, `unfreeze_product`, `add_to_shopping_list`). |
| `recipeExpirationFlow` | Recipes | Expiring products with quantities | Suggests creative zero-waste recipes prioritizing ingredients closest to expiration. |
| `recipeFromIngredientsFlow` | Recipes | Selected ingredient strings | Creates bespoke recipes strictly bounded by the selected inventory items. |
| `recipeChatbotFlow` | Chat | Culinary question, pantry items | Interactive conversational gastronomic chef. |
| `antiWasteWeeklyPlanFlow` | Planning | 7-day date list, expiring products | Schedules 7 days x 4 meal slots (`colazione`, `pranzo`, `merenda`, `cena`), front-loading expiring items to Mon-Wed. |
| `singleMealSuggestionFlow` | Planning | Slot type, day, expiring products | Recommends a targeted meal for a specific empty calendar slot. |
| `extractStructuredRecipeFlow`| Parsing | Freeform text or chat recipe | Converts unstructured markdown or chat text into a typed `Recipe` schema with parsed ingredients, quantities, and steps. |
| `detectMemoryPrinciplesFlow` | Memory | User chat message, known facts | Autonomously detects long-term personal facts (taste preferences, allergies, dietary constraints, household size) and formats them into atomic principles. |

---

## 5. Real-Time Multimodal Voice Engine (`GeminiLiveClient`)

PantryAI includes a native bidirectional streaming voice assistant (`lib/audio/geminiLiveClient.ts`):
- **Protocol**: Direct WebSocket connection to Google AI Studio Live API:
  `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContent?key=...`
- **Model**: `gemini-3.8-live` (or `gemini-2.5-flash-native-audio`).
- **Audio Pipeline**:
  - Captures microphone input via browser `navigator.mediaDevices.getUserMedia`.
  - Downsamples PCM audio via `AudioWorklet` or `ScriptProcessorNode` to 16kHz mono.
  - Streams real-time base64 PCM chunks to Gemini.
  - Decodes returned 24kHz PCM audio chunks and plays them seamlessly via the Web Audio API timeline.
- **Key Features**:
  - **Acoustic Echo Guard**: Filters out assistant-spoken utterances (`chefSpokenUtterances`) to prevent the model from interrupting itself.
  - **Instant Barge-in**: User speech immediately stops active playback nodes and clears audio queues.
  - **Audio Visualizer Levels**: Dispatches normalized 0-1 amplitude callbacks (`onAudioLevel`) for smooth UI soundwave animations.

---

## 6. Model Context Protocol (MCP) Server

PantryAI implements a full-featured Model Context Protocol (MCP) server, allowing external AI agents (like Antigravity, Claude Desktop, and IDE tools) to interact directly with the user's pantry.

### 6.1 Dual Transport Architecture
1. **Remote HTTP Endpoint (`app/api/mcp/route.ts`)**:
   - JSON-RPC 2.0 streamable endpoint at `/api/mcp`.
   - Authenticated via Bearer token (`users/{userId}.mcpToken`), generated and rotated directly in `/profilo`.
   - Supports `initialize`, `ping`, `tools/list`, `tools/call`, `prompts/list`, and `resources/list`.
2. **Local Stdio CLI (`scripts/mcp-server.mjs`)**:
   - Stdio transport for local agent execution.
   - Reads token from `PANTRY_MCP_TOKEN` environment variable.

### 6.2 Tool Ecosystem (`lib/mcp/tools.ts`)
Over 28 tools covering:
- **Inventory**: `pantry_get_summary`, `pantry_list_items`, `pantry_get_item`, `pantry_add_item`, `pantry_update_item`, `pantry_open_item`, `pantry_freeze_item`, `pantry_unfreeze_item`, `pantry_consume_item`, `pantry_delete_item`, `pantry_export_all_data`.
- **Shopping List**: `shopping_list_get`, `shopping_list_add`, `shopping_list_set_status`, `shopping_list_checkout`, `shopping_list_remove`.
- **Meal Planning**: `meal_plan_get_weekly`, `meal_plan_set_slot`, `meal_plan_remove_slot`, `meal_plan_clear_week`.
- **Recipes**: `recipes_list`, `recipes_get`, `recipes_save`, `recipes_delete`, `recipes_suggest_anti_waste`.
- **History & Waste**: `history_get_logs`, `history_get_summary`.
- **Management**: `pantry_list_pantries`, `pantry_switch_current`, `pantry_manage_categories`.

---

## 7. 3-Tier Offline-First Data Synchronization

```
┌────────────────────────────────────────────────────────┐
│               TIER 1: FIRESTORE PERSISTENT             │
│            Multi-tab IndexedDB cache manager           │
└───────────────────────────┬────────────────────────────┘
                            │
┌───────────────────────────▼────────────────────────────┐
│               TIER 2: BROWSER INDEXEDDB                │
│    Database: PantryAIOfflineDB (v1)                    │
│    Stores: cachedProducts, cachedShoppingItems,        │
│            mutationsQueue                              │
└───────────────────────────┬────────────────────────────┘
                            │
┌───────────────────────────▼────────────────────────────┐
│               TIER 3: SYNCMANAGER REPLAY               │
│    Queues failed/offline mutations                     │
│    Listens to 'online' event & replays FIFO            │
│    Dispatches: 'inventory-updated', 'shopping-updated' │
└────────────────────────────────────────────────────────┘
```

1. **Tier 1 (Firestore Multi-Tab Cache)**: Firestore Client SDK retains local copies of active queries across browser tabs.
2. **Tier 2 (Client IndexedDB `PantryAIOfflineDB`)**: Explicit client-side offline object stores (`cachedProducts`, `cachedShoppingItems`, `mutationsQueue`) managed by `lib/offline/indexedDb.ts`.
3. **Tier 3 (SyncManager `lib/offline/syncManager.ts`)**:
   - Catches mutation failures when `navigator.onLine === false` or network drops.
   - Enqueues mutation payloads (`CONSUME_PRODUCT`, `OPEN_PRODUCT`, `UPDATE_PRODUCT_QTY`, `SET_SHOPPING_STATUS`, etc.).
   - Replays mutations in chronological order once connectivity is restored.
   - Broadcasts DOM events (`inventory-updated`, `shopping-list-updated`) to synchronize active React views.
4. **Service Worker (`app/sw.ts` via Serwist)**:
   - Caches static Next.js assets (`CacheFirst` / `StaleWhileRevalidate`).
   - Caches Open Food Facts image URLs (`https://images.openfoodfacts.org/...`) with a 14-day expiry.
   - Listens to Web Push events (`push`, `notificationclick`) for expiry reminders.
