# Codebase Architecture & Tech Stack Analysis — PantryAI

## 1. Executive Summary

**PantryAI** (`pantry-ai-pwa` v1.1.0-beta) is an advanced, progressive web application (PWA) designed for intelligent pantry and inventory management, anti-waste meal planning, voice-assisted cooking, smart multimodal receipt/food scanning, and automated cross-device synchronization.

The application is built on **Next.js 16.2.6** using the **App Router**, **React 19.2.4**, **Tailwind CSS v4** with `@tailwindcss/postcss`, and integrates Google's **Genkit AI framework** (`^1.39.0`) backed by Gemini models (`gemini-3.1-flash-lite`), bidirectional real-time audio via **Gemini Live Multimodal WebSocket**, **Firebase v12 & Firebase Admin v14** with offline persistent cache, **Serwist PWA** service workers with Web Push notifications, and full **Model Context Protocol (MCP)** server capabilities (both HTTP/SSE endpoint and stdio CLI).

---

## 2. Tech Stack & Version Matrix

| Technology | Version / Spec | Purpose / Role |
| :--- | :--- | :--- |
| **Framework** | Next.js `16.2.6` | App Router, Server Components & Server Actions (`"use server"`), Route Handlers |
| **Runtime / Library** | React `19.2.4` / React DOM `19.2.4` | Modern React 19 architecture, Concurrent features |
| **Language & Typings** | TypeScript `^5`, Node typings `^20`, React typings `^19` | Strict mode typing (`"strict": true`, `"moduleResolution": "bundler"`) |
| **Styling & Design** | Tailwind CSS `^4.0.0`, `@tailwindcss/postcss` | Modern CSS-first Tailwind configuration (`@import "tailwindcss";`, `@theme inline`) |
| **Icons & UI** | `lucide-react` `^1.16.0` | Unified iconography across desktop and mobile shells |
| **AI Orchestration** | `genkit` `^1.39.0`, `@genkit-ai/google-genai` `^1.39.0` | Google Genkit flows with schema validation via `zod` `^3.24.2` |
| **Model Runtime** | `gemini-3.1-flash-lite` (default via env `GEMINI_MODEL`) | Vision OCR, multi-action voice dictation, conversational chef copilot |
| **Live Voice** | Custom `GeminiLiveClient` | WebSockets audio streaming (Full-Duplex, Acoustic Echo Guard, Barge-in) |
| **Database & Auth (Client)** | `firebase` `^12.13.0` | Firestore client with multi-tab persistent cache (`persistentMultipleTabManager`), Google Auth |
| **Database & Auth (Server)** | `firebase-admin` `^14.1.0` | Server-side Firestore, Firebase Cloud Messaging (FCM), Service Account credentials |
| **PWA & Offline** | `@serwist/next` `^9.5.11`, `serwist` `^9.5.11` | Custom Service Worker (`app/sw.ts`), IndexedDB offline mutation queue (`PantryAIOfflineDB`) |
| **Scanner & Camera** | `html5-qrcode` `^2.3.8` | Barcode and QR code scanning for inventory intake |
| **MCP Protocol** | `@modelcontextprotocol/sdk` `^1.29.0` | Official MCP server via HTTP endpoint (`/api/mcp`) & stdio CLI (`scripts/mcp-server.mjs`) |
| **Data Enrichment** | Open Food Facts API (`lib/api/openFoodFacts.ts`) | Automatic product name, barcode lookup, category, and nutritional data |

---

## 3. Directory & Layout Architecture

```
PantryAI/
├── app/                                 # Next.js 16 App Router root
│   ├── (app)/                           # Authenticated application route group
│   │   ├── AppGuard.tsx                 # Route protection, auth listener & default pantry selection
│   │   ├── AppLayoutShell.tsx           # Adaptive layout (Desktop sidebar / Mobile bottom nav & FAB)
│   │   ├── layout.tsx                   # AppLayout combining AppGuard, Providers, AppLayoutShell
│   │   ├── dispense/                    # Pantry settings & collaboration
│   │   │   └── [pantryId]/impostazioni/page.tsx
│   │   ├── inventario/page.tsx          # Inventory management (primary landing)
│   │   ├── lista-della-spesa/page.tsx   # Shopping list with restock & checkout
│   │   ├── piano-settimanale/page.tsx   # Anti-waste weekly meal planner
│   │   ├── ricettario/page.tsx          # Saved recipes catalog & management
│   │   ├── ricette-ai/page.tsx          # AI Recipe generation from expiring ingredients
│   │   ├── spreco/page.tsx              # Anti-waste analytics, savings & statistics
│   │   ├── profilo/                     # User profile, MCP token, settings
│   │   │   ├── memoria/page.tsx         # User memory principles & dietary preferences
│   │   │   ├── sviluppo/page.tsx        # Developer portal, tokens & logs
│   │   │   └── sviluppo/genkit/page.tsx # Genkit architecture visualizer & telemetry
│   │   └── genkit/page.tsx              # Genkit redirect/alias
│   ├── (auth)/                          # Unauthenticated authentication flow
│   │   ├── login/page.tsx               # Google OAuth login
│   │   └── access-to-pantry/page.tsx    # Pantry creation / invite acceptance onboarding
│   ├── (test)/                          # Isolated testing routes
│   │   └── test-page/page.tsx           # Experimental component testbench
│   ├── api/                             # Serverless API Route Handlers
│   │   ├── cron/check-expirations/      # Scheduled background job for expiration push notifications
│   │   ├── log-performance/             # Telemetry & performance metric collection
│   │   ├── mcp/                         # HTTP/SSE JSON-RPC 2.0 MCP server route
│   │   └── notifications/test/          # Web Push test endpoint
│   ├── favicon.ico
│   ├── globals.css                      # Tailwind v4 import, theme inline variables, safe-area helpers
│   ├── layout.tsx                       # RootLayout (WebVitalTracker, metadata, viewport)
│   ├── manifest.ts                      # Dynamic Web App Manifest
│   ├── page.tsx                         # Root redirect to /inventario
│   └── sw.ts                            # Serwist Service Worker (caching, background push, notification clicks)
├── components/                          # Reusable UI component library
│   ├── assistant/                       # Copilot assistant modal & docked split view
│   ├── items/                           # Product list items, shopping list items
│   ├── layout/                          # DesktopSidebar, DownNavbar, InventoryTopBar, MobileProfileButton
│   ├── meal-plan/                       # Meal slots, assignment modals, review sheets
│   ├── memory/                          # User memory principles, dietary badges
│   ├── monitoring/                      # WebVitalTracker client component
│   ├── navigation/                      # NavCustomizationPopup
│   ├── offline/                         # OfflineBanner network alert
│   ├── popups/                          # Barcode scanner, Vision review sheet, Product modals, category manager
│   ├── recipes/                         # Recipe carousel, inline details
│   ├── skeletons/                       # Loading skeletons for all cards and list items
│   ├── ui/                              # MarkdownRenderer, Skeleton
│   └── voice/                           # GlobalVoiceFab, LiveVoiceChefBar, VoiceDictationModal
├── context/                             # React Context providers
│   ├── AssistantContext.tsx             # Global AI Copilot toggle & keyboard shortcut (Cmd+J)
│   └── LiveChefContext.tsx              # Live Chef WebSockets audio streaming session state
├── lib/                                 # Business logic & external service integrations
│   ├── api/openFoodFacts.ts             # Open Food Facts barcode lookup & caching
│   ├── audio/geminiLiveClient.ts        # Gemini Live WebSockets audio engine (Web Audio API)
│   ├── firebase.ts                      # Client Firebase v12 initialization with persistent local cache
│   ├── firebase-admin.ts                # Server Firebase Admin v14 singleton
│   ├── firestore/                       # Modular Firestore CRUD (products, pantries, mealPlan, etc.)
│   ├── genkit/                          # Genkit flows, manifest, types, server actions
│   ├── mcp/                             # MCP authentication, tool definitions, tool executors
│   ├── notifications/fcmClient.ts       # Client Web Push / FCM registration
│   ├── offline/                         # IndexedDB wrapper & offline mutation synchronization
│   ├── performance-logger.ts            # Client & server metric logger
│   ├── recipes/recipeParser.ts          # Recipe parser & AI text converter
│   └── utils/                           # Food category icons & ingredient matchers
├── scripts/                             # Utility & development scripts
│   ├── mcp-server.mjs / .cjs            # Stdio transport MCP server executable
│   ├── start-genkit.mjs / ui.mjs        # Genkit dev environment runners
│   ├── test-genkit-flows.mjs            # CLI Genkit flows test suite
│   └── import.ts / assign-icons.cjs     # Data migration & asset tools
├── types/                               # TypeScript domain type definitions
│   ├── assistant/assistantType.ts       # Copilot chat messages and action proposals
│   └── firestore/                       # Product, Pantry, Recipe, MealPlan, UserProfile types
├── next.config.ts                       # Next.js configuration (Serwist, allowedDevOrigins, serverExternalPackages)
├── tsconfig.json                        # TS 5 compiler options with "@/*" path alias
├── eslint.config.mjs                    # Flat ESLint 9 configuration with Next core web vitals
├── postcss.config.mjs                   # PostCSS configuration loading @tailwindcss/postcss
└── AGENTS.md                            # Next.js 16 breaking change warning
```

---

## 4. Module Boundaries & Key Subsystems

### 4.1 Authentication & Route Guarding (`app/(app)/AppGuard.tsx`)
- Client-side state machine using Firebase Auth `onAuthStateChanged`.
- Redirects unauthenticated users to `/login`.
- Automatically syncs basic user profile to Firestore `users/{uid}` via `syncUserProfileData(userAuth)`.
- Verifies pantry access: if `userProfilePantryIds` is empty, routes user to `/access-to-pantry`.
- Resolves preferred active pantry (`userProfileCurrentPantryId`), defaulting to first available pantry.

### 4.2 Adaptive Layout Shell (`app/(app)/AppLayoutShell.tsx`)
- **Desktop (>= 768px)**:
  - Fixed left sidebar (`DesktopSidebar.tsx`) with navigation, user profile, pantry selector.
  - Right-side docked split view for AI Copilot (`AssistantChatModal mode="docked"` w-[420px] - w-[480px]).
  - Main scrollable content column.
- **Mobile (< 768px)**:
  - Bottom navigation bar (`DownNavbar.tsx`) with safe-area insets.
  - Floating action button for live voice (`GlobalVoiceFab.tsx`).
  - Modal overlay for AI Copilot (`AssistantChatModal mode="modal"`).

### 4.3 AI Engine & Genkit Subsystem (`lib/genkit/`)
- Encapsulated behind Next.js server actions (`"use server"` in `lib/genkit/genkit.ts`).
- Flows defined in `lib/genkit/flows.ts` and cataloged in `lib/genkit/manifest.ts`:
  1. `analyzeImageProductsFlow`: Smart Vision Multi-Alimento & OCR Scadenze (analyzes up to 8 items simultaneously from camera/upload).
  2. `voiceDictationParserFlow`: Audio dictation transcription & multi-action intent parser (open, freeze, consume, restock).
  3. `pantryCopilotFlow`: Global chat assistant generating conversational answers + executable structured actions (`proposedActions`).
  4. `recipeExpirationFlow`: Generates zero-waste recipes prioritizing expiring items.
  5. `recipeFromIngredientsFlow`: Recipes generated from selected ingredients.
  6. `recipeChatbotFlow`: Interactive conversational culinary chef.
  7. `antiWasteWeeklyPlanFlow`: 7-day meal planner minimizing inventory waste.
  8. `singleMealSuggestionFlow`: Targeted single-slot meal generator.
  9. `memorySpecialistFlow`: Extracts and maintains user dietary habits, allergens, preferences.
  10. `extractStructuredRecipeFlow`: Converts freeform recipe text into structured recipe format.
  11. `generateMealInstructionsFlow`: Step-by-step cooking guide.
  12. `detectMemoryPrinciplesFlow`: Automatic preference discovery from chat interactions.

### 4.4 Real-time Voice & Audio Streaming (`lib/audio/geminiLiveClient.ts`)
- Implements bidirectional Gemini Live Multimodal WebSocket client connecting directly to Google AI Studio.
- Features:
  - Full-duplex audio with Acoustic Echo Guard.
  - Hardware/software mute & instant Barge-in detection.
  - Real-time continuous speech transcription (interim + final streaming).
  - Audio visualizer level callbacks (`onAudioLevel`).

### 4.5 Offline-First Architecture & Synchronization (`lib/offline/`)
- Three-tier data persistence:
  1. **Firestore Persistent Local Cache**: `persistentMultipleTabManager` enables multi-tab synchronization and instant local reads.
  2. **Client-side IndexedDB (`PantryAIOfflineDB`)**: Stores `cachedProducts`, `cachedShoppingItems`, and `mutationsQueue`.
  3. **SyncManager (`lib/offline/syncManager.ts`)**: Queues mutations when offline (`CONSUME_PRODUCT`, `OPEN_PRODUCT`, `FREEZE_PRODUCT`, `SET_SHOPPING_STATUS`, etc.) and automatically replays them sequentially upon reconnect.
- Service Worker (`app/sw.ts` via `@serwist/next`): Caches static assets, Open Food Facts external images (`CacheFirst`, 14-day expiration), and handles background push events.

### 4.6 Model Context Protocol (MCP) Server (`lib/mcp/` & `app/api/mcp/`)
- PantryAI exposes its entire inventory, shopping list, meal planner, recipe book, and history as an MCP server.
- Supports two transports:
  - **HTTP JSON-RPC 2.0 / SSE endpoint** at `/api/mcp` with Bearer token authentication (`mcpToken` stored on user doc in Firestore).
  - **Local Stdio CLI transport** via `node scripts/mcp-server.mjs`.
- Tools available: `pantry_get_summary`, `pantry_export_all_data`, `pantry_list_items`, `pantry_get_item`, `pantry_add_item`, `pantry_update_item`, `pantry_open_item`, `pantry_freeze_item`, `pantry_unfreeze_item`, `pantry_consume_item`, `pantry_delete_item`, `shopping_list_get`, `shopping_list_add`, `shopping_list_set_status`, `shopping_list_checkout`, `shopping_list_remove`, `meal_plan_get_weekly`, `meal_plan_set_slot`, `meal_plan_remove_slot`, `meal_plan_clear_week`, `recipes_list`, `recipes_get`, `recipes_save`, `recipes_delete`, `recipes_suggest_anti_waste`, `history_get_logs`, `history_get_summary`, `pantry_list_pantries`, `pantry_switch_current`, `pantry_manage_categories`.

---

## 5. Build, Lint & Execution Scripts

| Script | Command | Behavior & Details |
| :--- | :--- | :--- |
| `npm run dev` | `next dev --webpack -H 0.0.0.0` | Starts development server on port 3000 listening on all interfaces. Forces Webpack (Serwist requirement). |
| `npm run dev:https` | `next dev --webpack --experimental-https -H 0.0.0.0` | Runs dev server with self-signed HTTPS (certificates in `certificates/`). Required for testing camera / PWA features on mobile devices via LAN. |
| `npm run dev:turbo` | `next dev --turbo -H 0.0.0.0` | Starts Next.js Turbopack dev server (experimental). |
| `npm run build` | `next build --webpack` | Compiles application with Webpack. Serwist compiles `app/sw.ts` into `public/sw.js`. |
| `npm run start` | `next start -H 0.0.0.0` | Runs production server. |
| `npm run lint` | `eslint` | Flat ESLint config checking `core-web-vitals` and TypeScript. |
| `npm run typecheck` | `tsc --noEmit` | Strict TypeScript compiler validation. |
| `npm run genkit` | `node scripts/start-genkit.mjs` | Spawns Genkit dev runtime with flows watch mode. |
| `npm run genkit:ui` | `node scripts/start-genkit-ui.mjs` | Launches Genkit developer UI dashboard. |
| `npm run genkit:test`| `tsx scripts/test-genkit-flows.mjs` | Runs automated test suite on Genkit flows. |

### Special Build Rule (from `AGENTS.md`)
- Next.js 16 has breaking API changes compared to Next.js 14/15 (e.g. async route parameters/searchParams, server external packages, Serwist integration requiring Webpack bundling rather than Turbopack in production builds).
- Note from `next.config.ts`: `serverExternalPackages` is configured for `genkit` and its sub-modules to prevent bundling issues on the server runtime.

---

## 6. Key Configuration Files Summary

1. **`next.config.ts`**:
   - Wraps config with `withSerwist` (`swSrc: "app/sw.ts"`, `swDest: "public/sw.js"`, disabled in development).
   - Dynamically resolves LAN IPv4 addresses in `allowedDevOrigins` to permit cross-device LAN development.
   - Declares `serverExternalPackages: ["genkit", "@genkit-ai/core", "@genkit-ai/google-genai", "@genkit-ai/ai"]`.
   - Allows Google user avatar images (`lh3.googleusercontent.com`).
   - Redirects `/genkit` and `/architettura` to `/profilo/sviluppo/genkit`.

2. **`tsconfig.json`**:
   - `target: "ES2017"`, `moduleResolution: "bundler"`, `strict: true`.
   - Path alias: `"@/*": ["./*"]` maps directly to root.

3. **`eslint.config.mjs`**:
   - Flat configuration (`eslint/config`).
   - Extends `eslint-config-next/core-web-vitals` and `eslint-config-next/typescript`.
   - Ignores `.next/**`, `out/**`, `build/**`, `scripts/**`, `public/**`.

4. **`app/globals.css` & `postcss.config.mjs`**:
   - Modern Tailwind v4 setup via `@tailwindcss/postcss`.
   - Uses `@theme inline` for custom tokens and defines safe-area padding helpers (`.pt-safe`, `.pb-safe`).
