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
│ ┌──────────────────┐ ┌──────────────────┐ ┌──────────────────────────────┐ │
│ │  DATA & OFFLINE  │ │    AI ENGINE     │ │     LIVE VOICE ENGINE        │ │
│ │ • Firestore v12  │ │ • Genkit 1.39    │ │ • GeminiLiveClient           │ │
│ │   (Single-layer  │ │ • 12 Typed Flows │ │ • Ephemeral Token Bidi WS    │ │
│ │    Persistent    │ │ • Gemini Flash   │ │ • Web Audio API (PCM 16/24k) │ │
│ │    Local Cache)  │ │   (3.1 / 3.8)    │ │ • Acoustic Echo Guard        │ │
│ │ • Zero custom    │ │ • safeAiGenerate │ │ • Barge-in + serverTurnActive│ │
│ │   IndexedDB sync │ │ • REST /api/v1/* │ └──────────────────────────────┘ │
│ └──────────────────┘ └──────────────────┘                                  │
│           │                   ▲                           ▲                │
│           ▼                   │                           │                │
│ ┌────────────────────────────────────────────────────────────────────────┐ │
│ │                           SERVER & CLOUD LAYER                         │ │
│ │ • REST API v1 (/api/v1/pantries/*, /ai/*, /mcp/token, /notifications)  │ │
│ │ • MCP JSON-RPC 2.0 (/api/mcp + scripts/mcp-stdio.ts via lib/mcp/)      │ │
│ │ • Cron fail-closed (/api/cron/check-expirations via vercel.json)       │ │
│ │ • Pure Domain Layer (lib/domain/: 0 Firebase/Next/React imports)       │ │
│ │ • Firebase Admin v14 (Auth JWT verification, FCM Web Push + APNs)      │ │
│ │ • Open Food Facts API (Barcode & Nutritional Enrichment)               │ │
│ └────────────────────────────────────────────────────────────────────────┘ │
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

### 4.2 The 12 Genkit AI Flows (`lib/genkit/flows/*` & `manifest.ts`)

| Flow Identifier | Category | Input | Output / Capabilities |
|---|---|---|---|
| `analyzeImageProductsFlow` | Vision | Base64 image (max 4.5MB, MIME whitelist, SSRF filtered) | Identifies food items, performs OCR on expiry dates, estimates produce freshness with today's date injected. |
| `voiceDictationParserFlow` | Voice | Base64 audio (WebM/MP4, max 15MB, SSRF filtered) | Transcribes speech and parses intent into structured inventory operations with strict dietary-safe matching. |
| `pantryCopilotFlow` | Assistant | Message, history, pantry inventory, memory | Generates conversational answers + validated Action Cards (`add_product`, `update_quantity`, `consume_product`, `open_product`, `freeze_product`, `unfreeze_product`, `add_to_shopping_list`, `add_memory_fact`). |
| `recipeExpirationFlow` | Recipes | Expiring products, `userDietaryContext` | Suggests creative zero-waste recipes prioritizing ingredients closest to expiration. |
| `recipeFromIngredientsFlow` | Recipes | Selected ingredient strings, `userDietaryContext` | Creates bespoke recipes strictly bounded by the selected inventory items. |
| `recipeChatbotFlow` | Chat | Culinary question, history (last 12), pantry items, `userDietaryContext` | Interactive conversational gastronomic chef. |
| `antiWasteWeeklyPlanFlow` | Planning | 7-day date list, expiring products, `userDietaryContext` | Schedules 7 days x 4 meal slots (`colazione`, `pranzo`, `merenda`, `cena`), 45s/8192 tokens budget. |
| `singleMealSuggestionFlow` | Planning | Slot type, day, expiring products, `userDietaryContext` | Recommends a targeted meal for a specific empty calendar slot. |
| `extractStructuredRecipeFlow`| Parsing | Freeform text or chat recipe | Converts unstructured markdown or chat text into a typed `Recipe` schema. |
| `generateMealInstructionsFlow` | Recipes | Meal title, ingredients, notes, `userDietaryContext` | Generates concise step-by-step cooking instructions for a scheduled meal slot. |
| `detectMemoryPrinciplesFlow` | Memory | User chat message, known facts | Autonomously detects long-term personal facts and formats them into atomic principles. |
| `memorySpecialistFlow` | Memory | Message, history, `userDietaryContext` | Dedicated memory specialist returning `success: false` and empty actions on errors (no false successes). |

---

## 5. Real-Time Multimodal Voice Engine (`GeminiLiveClient`)

PantryAI includes a native bidirectional streaming voice assistant (`lib/audio/geminiLiveClient.ts`):
- **Protocol**: Direct WebSocket connection via **Ephemeral Token** (`POST /api/v1/ai/live-token` → Google `v1alpha/auth_tokens`):
  `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained?access_token=...`
  Never exposes the server `GEMINI_API_KEY` to browsers or mobile clients.
- **Input format**: Sends audio chunks via `realtimeInput.audio` (never deprecated `mediaChunks`).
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
   - JSON-RPC 2.0 endpoint at `/api/mcp` with full CORS headers (including `OPTIONS` and `204` for `notifications/*`).
   - Authenticated via opaque Bearer token (`pantry_mcp_*`), verified by SHA-256 hash lookup in server-only `mcpTokens/{tokenHash}` (managed via `/api/v1/mcp/token`).
   - Supports `initialize`, `ping`, `tools/list`, `tools/call`, `prompts/list`, `prompts/get`, `resources/list`, and `resources/read`.
2. **Local Stdio CLI (`scripts/mcp-stdio.ts`)**:
   - Thin stdio transport reusing the exact same `lib/mcp/` canonical modules.
   - Requires a valid `PANTRY_MCP_TOKEN` environment variable (no fallback to first DB user).

### 6.2 Tool Ecosystem (`lib/mcp/tools/*`)
31 modular tools across `inventory.ts`, `shopping.ts`, `recipes.ts`, `mealPlan.ts`, `history.ts`, and `pantries.ts` (routed via `lib/mcp/tools/index.ts` with uniform `{ isError: true }` error wrapping).

---

## 7. Single-Layer Offline Persistence

PantryAI uses **Firestore Native `persistentLocalCache`** (multi-tab IndexedDB cache managed by the Firebase SDK) as its single offline source of truth:
- Custom IndexedDB caches and parallel replay queues (`lib/offline/`) were removed to prevent split-brain conflicts with Firestore.
- **Service Worker (`app/sw.ts` via Serwist)**: precaches App Shell assets, caches Open Food Facts images, and handles Web Push events (`push`, `notificationclick`) using `/icon-192x192.png`.
