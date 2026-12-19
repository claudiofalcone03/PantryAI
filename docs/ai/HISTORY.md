# 📜 PantryAI — Agent Modification History & Continuation Log

This document serves as the persistent, chronological memory log for AI agents collaborating on PantryAI. It bridges chat sessions, eliminates repetitive codebase scans, and tracks architectural decisions and technical modifications over time.

---

## 🧭 Instructions for Future AI Agents

### 1. At the Beginning of Every Session
- Read the latest 1–2 entries in this file to understand recent changes, active decisions, and unresolved tasks.
- Read [`docs/ai/INDEX.md`](./INDEX.md) and any relevant topic documents (`ARCHITECTURE.md`, `DATA_MODELS.md`, etc.).
- Run `npm run typecheck` to confirm the baseline state before writing any code.

### 2. At the Conclusion of Every Session
- Run the full verification suite: `npm run typecheck`, `npm run lint`, and `npm run genkit:test`.
- Copy the **Session Entry Template** below and append your entry to the **top** of the Log section (reverse-chronological order).
- If your work modified user-facing behavior or fixed user-reported issues, also update the `[Unreleased]` section of the root `CHANGELOG.md`.

---

## 📝 Session Entry Template

```markdown
### [YYYY-MM-DD HH:MM UTC] — <Short Title / Primary Objective>
- **Session / Task**: <Brief description of the user request or objective>
- **Agent / Author**: <Agent archetype, tool, or engineer name>
- **Files Modified / Created**:
  - `path/to/file1.ts`: <Summary of edits>
  - `path/to/file2.tsx`: <Summary of edits>
- **Architectural & Design Decisions**:
  - <Key decision 1 and rationale>
  - <Key decision 2 and rationale>
- **Verification Performed**:
  - `npm run typecheck`: <Result, e.g. Passed (0 errors)>
  - `npm run lint`: <Result, e.g. Passed (0 errors)>
  - `npm run genkit:test`: <Result, e.g. Passed (6/6 tests, 10 flows)>
- **Outstanding Notes & Next Steps**:
  - <Any remaining work, caveats, or follow-ups for subsequent sessions>
```

---

## 🪵 Modification Log

### [2026-12-19 22:55 UTC] — Fix Horizontal Scroll & Overflow on `/ricettario`
- **Session / Task**: Fix unintended page-level horizontal overflow and improve intentional horizontal carousel/chip scrolling UX on `/ricettario` across mobile and desktop.
- **Agent / Author**: Antigravity
- **Files Modified / Created**:
  - `app/(app)/ricettario/page.tsx`: Constrained root container (`min-w-0 w-full max-h-[100dvh]`), added `min-w-0` on header title wrapper (fixing broken `truncate` in flex), changed invalid `xs:inline` to `sm:inline` on `"Piano Pasti"`, locked `<main>` to `overflow-y-auto overflow-x-hidden min-w-0` with `w-full min-w-0` on both sections, removed `-mx-2` from the chat scroll container and added `overflow-x-hidden overscroll-y-contain min-w-0`, and added `min-w-0 break-words` on chat rows/bubbles.
  - `components/recipes/RecipeCarousel.tsx`: Replaced `-mx-4 px-4` (which overflowed `<main className="p-3">` by 8px on mobile) with exact `-mx-3 px-3`, isolated horizontal scrollers (`overflow-x-auto overflow-y-hidden overscroll-x-contain snap-x snap-proximity`), removed clipping `scale-[1.01]` in favor of `ring-1`, sized carousel cards responsively (`w-[min(265px,calc(100%-1.75rem))] sm:w-[265px] shrink-0 snap-start`), added `shrink-0` to skeleton cards, made the tab switcher safe on narrow viewports, and added smooth desktop `<` / `>` scroll buttons + edge fade state via passive scroll + `ResizeObserver` callbacks.
  - `components/recipes/RecipeInlineDetail.tsx`: Added `w-full min-w-0 overflow-x-clip` on card root, `min-w-0` on both 2-column grid tracks, `break-words` on title, and bounded ingredient quantity truncation with `gap-2`.
  - `components/ui/MarkdownRenderer.tsx` & `components/memory/TraceabilityBadge.tsx`: Added `[overflow-wrap:anywhere] min-w-0 max-w-full` and `break-words` on inline code, plus `max-w-full` and `flex-wrap` on `TraceabilityBadge` so long strings/badges never widen chat bubbles.
  - `app/globals.css`: Added `.horizontal-scroll-fade` with registered `@property --fade-start` / `--fade-end`, progressive `animation-timeline: scroll(self inline)`, and `[data-fade-left]` / `[data-fade-right]` fallback (per Modern Web Guidance `scrollability-affordance-hints`).
- **Architectural & Design Decisions**:
  - Eliminated root causes of horizontal overflow (`-mx-4` vs `p-3`, implicit `overflow-x: auto` on `overflow-y: auto` `<main>`, missing `min-w-0` on flex/grid children) rather than merely hiding overflow, while upgrading the carousel with scroll-snap, `overscroll-x-contain`, dynamic edge fades, and accessible desktop scroll controls.
- **Verification Performed**:
  - `npm run typecheck`: Passed (0 errors)
  - `npm run lint`: Passed (0 errors, 35 pre-existing warnings)
  - `npm run build`: Passed (25/25 routes + Serwist `/sw.js`)
- **Outstanding Notes & Next Steps**:
  - Changes left uncommitted locally (awaiting explicit user request before committing/pushing/deploying).

### [2026-12-19 22:36 UTC] — Fix Meal Plan Modal Scroll Bleed & Top-Layer Stacking on Mobile/iOS
- **Session / Task**: Fix background page scrolling when opening meal-plan modals (specifically `MealDetailModal` on `/piano-settimanale` on iPhone/PWA), then commit, push to `v1`, and deploy to production.
- **Agent / Author**: Antigravity
- **Files Modified / Created**:
  - `components/meal-plan/MealDetailModal.tsx`: Migrated from legacy `fixed inset-0 z-50` overlay to native top-layer `<dialog>` (`ModalDialog`), removed redundant manual `Escape` listener, added `useId()` + `<h1 id={titleId}>` `aria-labelledby`, added `shrink-0` on header/badge bar/footer and `flex-1 min-h-0 overflow-y-auto overscroll-contain` on the scrollable body, and replaced undefined shadcn surface/border/primary classes with consistent Tailwind `zinc`/`emerald` tokens.
  - `components/meal-plan/AssignMealModal.tsx`: Migrated from legacy `fixed inset-0 z-50` overlay to `ModalDialog` with `useId()` `labelledBy`, `shrink-0` header/tabs, and `flex-1 min-h-0 overflow-y-auto overscroll-contain` on the scrollable body (plus `overscroll-contain` on the inner recipes list).
  - `components/meal-plan/WeeklyShoppingReviewModal.tsx`: Migrated from legacy `fixed inset-0 z-50` overlay to `ModalDialog` with `useId()` `labelledBy`, `shrink-0` header/stats/toolbar/footer, and `flex-1 min-h-0 overflow-y-auto overscroll-contain` on the scrollable ingredients list.
- **Architectural & Design Decisions**:
  - Migrating all three meal-plan modals to `ModalDialog` promotes them to the browser top layer (above `DownNavbar` and `GlobalVoiceFab`), activates native `<dialog>` `inert` + `overscroll-behavior: contain` (per Modern Web Guidance `dialog` & `prevent-page-scroll-under-modal-dialog`), and engages the iOS Safari touch/wheel boundary containment guard without touching `html`/`body` overflow.
- **Verification Performed**:
  - `npm run typecheck`: Passed (0 errors)
  - `npm run lint`: Passed (0 errors, 35 pre-existing warnings)
  - `npm run build`: Passed (25/25 routes + Serwist `/sw.js`)
- **Outstanding Notes & Next Steps**:
  - Commit and push on branch `v1`, then deploy to Vercel production (`https://pantry-ai-pink.vercel.app`).

### [2026-12-19 14:59 UTC] — Fix Modal Background Scroll Bleed on iOS Safari & Deploy SVG Icon System
- **Session / Task**: Prevent background page scrolling while `ModalDialog` bottom-sheets are open on iPhone/Safari (reported on `Modifica Prodotto`), fix iOS `type="date"` grid overflow next to `CO₂`, and commit/push/deploy both this fix and the offline SVG food/home icon system.
- **Agent / Author**: Antigravity
- **Files Modified / Created**:
  - `app/globals.css`: Changed `dialog.pantry-modal` from `overflow: visible` to `overflow: hidden` so the `<dialog>` element forms a proper scroll container honoring `overscroll-behavior: contain` (per Modern Web Guidance `prevent-page-scroll-under-modal-dialog`).
  - `components/ui/ModalDialog.tsx`: Added non-passive `touchmove` and `wheel` scroll-containment listeners on `document` scoped to the topmost open `<dialog>` (stopping iOS/Safari background scroll on backdrop, header/footer, non-overflowing bodies, and scroll boundaries while keeping inner scrollables like `FoodIconPicker` smooth and never mutating `html`/`body` overflow or position).
  - `components/popups/ProductEditPopup.tsx`: Added `min-w-0` on the `Scadenza` / `CO₂` 2-column grid cells and `min-w-0 max-w-full appearance-none` on `input[type="date"]` to prevent horizontal overlap on iOS Safari.
- **Architectural & Design Decisions**:
  - Followed Modern Web Guidance (`prevent-page-scroll-under-modal-dialog` / `dialog`): fixed CSS scroll container establishment on `dialog:modal` + `::backdrop` and paired it with a lightweight touch/wheel boundary guard for iOS Safari without mutating `html`/`body` `overflow` or `position` (avoiding layout shift, scroll jump, and sticky-header breakage).
- **Verification Performed**:
  - `npm run typecheck`: Passed (0 errors)
  - `npm run lint`: Passed (0 errors, 35 pre-existing warnings)
  - `npm run build`: Passed (25/25 routes + Serwist `/sw.js`)
- **Outstanding Notes & Next Steps**:
  - Pushing and deploying both the SVG food/home icon system and the modal scroll-lock fix to Vercel Production (`https://pantry-ai-pink.vercel.app`) from branch `v1`.

### [2026-12-18 19:11 UTC] — Hybrid Offline SVG Food & Home Icon System (Iconito Food + Fluent Emoji Flat)
- **Session / Task**: Replace native OS emojis for food and household items with a curated hybrid open-source SVG icon system (Option 1: Iconito Food + Fluent Emoji Flat, both MIT) implemented locally only (no git commit/push).
- **Agent / Author**: Antigravity
- **Files Modified / Created**:
  - `public/icons/food/iconito/*.svg` (120 SVGs), `public/icons/food/fluent/*.svg` (95 SVGs), `public/icons/food/LICENSE.txt`: Exported 215 MIT-licensed vector SVG assets locally (`468 KB` total, zero external CDN dependency, zero JS bundle bloat).
  - `app/sw.ts`: Added dedicated `CacheFirst` runtime caching rule (`pantry-food-svg-icons`, `maxEntries: 300`, 90-day TTL) for `/icons/food/` before the generic `/icons/` rule.
  - `lib/utils/foodIcons.ts`: Rebuilt with `FOOD_ICON_REGISTRY` (215 typed icons with Italian labels/tags), `ITEM_ICON_GROUPS`, `EMOJI_TO_ICON_ID`, upgraded `FOOD_ICON_KEYWORDS` (multi-word + longest-first matching to prevent false substrings like `zucchina`/`zucca` or `latte`/`te`), `CATEGORY_FALLBACK_ICONS`, `getCategoryIcon`, `resolveFoodIconAsset`, and smart backward-compatible `getFoodIcon` (auto-upgrades legacy generic Firestore emojis to precise Iconito/Fluent SVGs while preserving custom overrides).
  - `components/ui/FoodIcon.tsx` (NEW) & `components/ui/FoodIconPicker.tsx` (NEW) & `components/index.ts`: Created reusable `FoodIcon` (`next/image` `unoptimized` with emoji fallback) and searchable `FoodIconPicker` (with `inline` mode for scrollable dialogs).
  - `components/items/ProductListItem.tsx`, `components/items/ShoppingListItem.tsx`, `components/popups/ProductAddPopup.tsx`, `components/popups/ProductEditPopup.tsx`, `components/popups/ManageCategoriesPopup.tsx`, `components/popups/CheckoutRestockModal.tsx`, `components/popups/AddToShoppingListDesktopModal.tsx`, `app/(app)/inventario/page.tsx`, `app/(app)/lista-della-spesa/page.tsx`: Wired `FoodIcon` and `FoodIconPicker` across all product cards, category pills (including custom `pantryCategoryIcons` on shopping list), and creation/edit/restock modals.
- **Architectural & Design Decisions**:
  - Stored SVGs as static files under `public/icons/food/` rendered via `<Image unoptimized />` instead of inlining ~450 KB of SVG markup into JS bundles, preserving fast mobile scrolling (1 DOM node per icon), avoiding SVG `<defs>` ID collisions, and enabling offline Serwist caching.
  - Preserved full Firestore backward compatibility so existing products with legacy Unicode emojis in `productIcon` or `pantryCategoryIcons` render seamlessly as SVGs without requiring a database migration.
- **Verification Performed**:
  - Custom registry & semantic integrity script: Passed (`215/215` SVG files verified on disk, `13/13` semantic and legacy-upgrade assertions passed).
  - `npm run typecheck`: Passed (0 errors).
  - `npm run lint`: Passed (0 errors, 35 pre-existing warnings).
  - `npm run build`: Passed (all routes + Serwist `/sw.js`).
- **Outstanding Notes & Next Steps**:
  - Changes left uncommitted locally as explicitly requested by the user (`"implementala solamente in locale poi ci penso io a pushare"`).

### [2026-12-18 18:53 UTC] — Render Formatted Markdown in Assistant Copilot Replies
- **Session / Task**: Fix raw Markdown syntax (e.g., literal `**bold**` markers) appearing in Assistente Dispensa replies, then commit, push on `v1`, and deploy to production.
- **Agent / Author**: Antigravity
- **Files Modified / Created**:
  - `components/assistant/AssistantChatModal.tsx`: Rendered assistant replies (`!isUser`) with existing `MarkdownRenderer` (`components/ui/MarkdownRenderer.tsx`) instead of raw `{msg.content}`, moving `whitespace-pre-wrap` to user bubbles only and keeping bold contrast high in light/dark themes.
- **Architectural & Design Decisions**:
  - Reused the project's zero-dependency `MarkdownRenderer` (already used in `/ricettario` and `RecipeInlineDetail`) to keep formatting consistent across AI surfaces without adding bundle weight.
- **Verification Performed**:
  - `npm run typecheck`: Passed (0 errors)
  - `npm run lint`: Passed (0 errors, 35 pre-existing warnings)
  - `npm run build`: Passed (25/25 routes + Serwist `/sw.js`)
- **Outstanding Notes & Next Steps**:
  - Deployed to Vercel production (`https://pantry-ai-pink.vercel.app`) from branch `v1`.

### [2026-12-18 18:25 UTC] — Mobile (`390×844`) Live Browser Audit & P0–P3 AI/UX Fixes
- **Session / Task**: Run live smartphone-viewport (`390×844`) exploration of PantryAI across all routes and AI features, diagnose errors from browser + server logs, author a prioritized remediation plan (`P0–P3`), implement all fixes, and re-verify live in mobile browser.
- **Agent / Author**: Antigravity
- **Files Modified / Created**:
  - `lib/firestore/pantries.ts`: Exported `toValidDate` and extended it to support serialized IndexedDB/JSON Firestore Timestamps (`{ seconds, nanoseconds }` / `{ _seconds }`) alongside `Timestamp`, `Date`, string, and number values.
  - `components/popups/BarcodeScannerPopup.tsx`: Fixed full-page crash (`Cannot clear while scan is ongoing` / `AbortError`) on switching `Barcode` ↔ `Foto IA` by decoupling `mode`/`isAnalyzingAI` into refs, serializing async `Html5Qrcode` stop/clear/start lifecycle with `Html5QrcodeScannerState` guards, and adding accessible labels.
  - `components/assistant/AssistantChatModal.tsx`: Replaced `.toMillis()` / `.toDate?.()` calls with `getEffectiveExpiryDate` / `toValidDate`, consumed live `useOptionalPantryData()` from `PantryDataContext`, separated `CLIENT_ERROR` from `SERVER_ERROR` without polluting Firestore chat history, replaced blocking `alert()` calls with inline voice feedback, and compacted mobile recording controls onto a single row at `390px`.
  - `components/voice/GlobalVoiceFab.tsx` & `app/(app)/lista-della-spesa/page.tsx`: Hid `GlobalVoiceFab` on `/ricettario` and while `isAssistantOpen` to prevent occluding chat/Live Chef controls; added extra mobile bottom padding on `/lista-della-spesa`.
  - `app/(app)/profilo/memoria/page.tsx`: Fixed unreadable white-on-white dark-mode cards by replacing non-existent Tailwind classes `dark:bg-zinc-850` / `dark:hover:bg-zinc-750` with `dark:bg-zinc-800/70` / `dark:hover:bg-zinc-700`.
  - `lib/audio/geminiLiveClient.ts` & `app/(app)/ricettario/page.tsx`: Stopped infinite `SpeechRecognition` restart loop on fatal errors (`network`, `not-allowed`, `service-not-allowed`, `audio-capture`) with backoff/retry cap, added a clear dismissible `liveError` banner and distinct `disconnected` status on `/ricettario`, and switched Live Chef expiry formatting to `getEffectiveExpiryDate`.
  - `app/(app)/AppGuard.tsx`, `context/PantryDataContext.tsx`, `lib/firestore/userMemory.ts`: Added single automatic `getIdToken(true)` retry on transient `permission-denied` errors during cold-reload auth initialization; exported `useOptionalPantryData`.
  - `components/meal-plan/MealSlotCard.tsx`, `app/(app)/piano-settimanale/page.tsx`, `lib/firestore/mealPlan.ts`: Eliminated nested interactive `<button>` inside `role="button"`, converted the 7-day strip to `grid-cols-7` (zero clipping at `390px`), replaced native `window.confirm()` with native `<dialog>` (`ModalDialog`), replaced `.toDate()` with `getEffectiveExpiryDate`, and added recursive `stripUndefinedDeep` before `setDoc` in `saveMealSlot` / `saveFullWeeklyMealPlan`.
  - `components/items/SelectItemForChatbot.tsx`: Upgraded to `ModalDialog` with search, A–Z sort, accessible close label, and default filtering of non-food household supplies (with toggle to show all).
  - `app/(app)/profilo/page.tsx`, `app/(app)/profilo/sviluppo/page.tsx`, `app/globals.css`, `app/layout.tsx`, `app/(app)/assistente/page.tsx` (NEW): Added `sizes="96px"` + `loading="eager"` on profile avatar, fixed `/profilo/sviluppo` dynamic flow count (`10`), cross-platform MCP snippet preview & mobile button wrap, added `color-scheme: light dark` to `:root` and `viewport`, and created `/assistente` deep-link opening Copilot without 404.
- **Architectural & Design Decisions**:
  - Kept camera lifecycle strictly bound to `[isOpen, facingMode]` so mode toggles (`Barcode` ↔ `Foto IA`) remain instantaneous and crash-free.
  - Applied Modern Web Guidance conventions (`<dialog>` confirmation with safe-action autofocus, `color-scheme: light dark` for native form controls).
- **Verification Performed**:
  - `npm run typecheck`: Passed (`0 errors`).
  - `npm run lint`: Passed (`0 errors`, 35 pre-existing warnings).
  - `npm run genkit:test`: Passed (`6/6` tests across all 10 Genkit flows).
  - Mobile browser (`390×844`) live verification on `http://localhost:3000`: Verified `/inventario`, `Foto IA` switch, `Assistente Dispensa` Copilot AI reply (`2.1s`), `/ricettario` FAB hiding + `Scegli ingredienti` + `Chef Live` (single warning, no loop), `/profilo/memoria` dark contrast, `/piano-settimanale` 7-day grid + in-app confirm dialog, `/profilo` image warnings resolved, `/profilo/sviluppo` MCP JSON preview, and `/assistente` redirect (`200`).
- **Outstanding Notes & Next Steps**:
  - Local `.env.local` (gitignored) was populated with Firebase client config (`pantryai-cee9e`) and user-provided `GEMINI_API_KEY`; consider enabling Vercel `Development` target for public `NEXT_PUBLIC_FIREBASE_*` vars so fresh clones pull cleanly.

### [2026-12-18 12:30 UTC] — iPhone PWA Performance, Shared Live Cache, Scroll-Snap Swipe & Product Lifecycle Fixes (`v1`)
- **Session / Task**: Optimize mobile iPhone PWA performance and responsiveness on branch `v1`, eliminate tab-switching reloads, fix iOS swipe-to-delete on shopping list, fix frozen/opened states remaining on zero-quantity/expired products, fix leading-zero quantity inputs (`01` → `011`) and sluggish `+/-` buttons, and apply targeted iOS-native visual polish following Modern Web Guidance and Firebase Firestore best practices.
- **Agent / Author**: Antigravity
- **Files Modified / Created**:
  - `context/PantryDataContext.tsx` (NEW): Shared persistent React context in `app/(app)/layout.tsx` using Firestore `onSnapshot` (backed by `persistentLocalCache`) for `users/{uid}`, active `pantries/{pantryId}`, `products`, and `shoppingListItems`, with optimistic local state helpers, one-shot session auto-cleanup of stale zero-quantity docs, and single-batch icon assignment.
  - `app/(app)/layout.tsx`, `app/(app)/AppGuard.tsx`, `app/(app)/AppLayoutShell.tsx`: Mounted `PantryDataProvider`, added cache-first `getDocFromCache` in `AppGuard`, converted `AssistantChatModal` (1,242 lines) to `next/dynamic`, and conditionally mounted `DesktopSidebar` / `DownNavbar` / `GlobalVoiceFab` via `useSyncExternalStore` so mobile never mounts desktop sidebar effects.
  - `components/layout/DownNavbar.tsx`, `components/layout/DesktopSidebar.tsx`, `components/layout/InventoryTopBar.tsx`, `components/layout/ShoppingListTopBar.tsx`, `components/voice/GlobalVoiceFab.tsx`: Consumed shared `usePantryData()`, removed duplicate `getDoc(users)` calls and infinite `animate-ping`, added shopping count badge and iOS glassmorphism/touch targets.
  - `lib/firestore/products.ts`, `lib/firestore/pantries.ts`, `lib/offline/syncManager.ts`, `lib/offline/indexedDb.ts`: Introduced `ZERO_QUANTITY_RESET_FIELDS` / `sanitizeZeroQuantityProduct` / `hasStaleZeroQuantityState` so `productQuantity <= 0` resets `isFrozen`, `productFrozenAt`, `productFrozenExpiryAt`, `frozenMonthsDuration`, `originalExpiryDateBeforeFreeze`, `isOpened`, `productOpenedAt`, `productOpenedExpiryAt`, `expiryDateProduct`; returned `null` from `getEffectiveExpiryDate` at qty `0`; batched `autoAssignIconsToPantryProducts`; parallelized `getUserPantries`; pruned deleted keys in IndexedDB cache.
  - `lib/firestore/shoppingList.ts`: Isolated `deleteDoc` on `shoppingListItems` from optional linked-product updates so deleting a shopping item (or clearing completed/all items) never fails when its inventory product was deleted.
  - `components/items/ShoppingListItem.tsx`, `app/(app)/lista-della-spesa/page.tsx`: Replaced JS `touchmove`/`translateX` swipe with native CSS Scroll Snap (`.shopping-swipe-track` 3-column grid: card + 88px real Delete button + deep-swipe commit zone via `IntersectionObserver` with Safari scroll-latching safety), optimistic updates, O(1) product lookup `Map`, and `role="status"` live announcements.
  - `components/ui/ModalDialog.tsx` (NEW), `components/ui/QuantityInput.tsx` (NEW): Built native `<dialog>` top-layer bottom-sheet wrapper (`showModal()`, `closedby="any"` + Safari pointer fallback, `overscroll-behavior: contain` on modal & backdrop) and string-draft numeric input (`inputMode="numeric"`) eliminating leading zeros (`01` → `011`) with accessible `44px` `−/+` steppers.
  - `components/items/ProductListItem.tsx`, `app/(app)/inventario/page.tsx`, `components/popups/ProductEditPopup.tsx`, `components/popups/ProductAddPopup.tsx`, `components/popups/RemoveQuantityPopup.tsx`, `components/popups/FreezeProductPopup.tsx`: Added instant optimistic `+/-` stepper with 350ms debounce & flush-on-unmount, stabilized memo callbacks, clear red **"Scaduto"** & muted **"Terminato"** states, `content-visibility: auto` only below-the-fold (`index >= 8`), bottom-sheet dialogs, and icons in `RemoveQuantityPopup`.
  - `app/globals.css`, `app/manifest.ts`, `app/sw.ts`, `app/layout.tsx`: Enabled native SF Pro (`var(--font-sans)`), `<dialog>` scroll containment & `.shopping-swipe-track` CSS, `start_url: "/inventario"`, fixed push icon paths to `/icon-192x192.png`, and added Firebase `preconnect` links.
- **Architectural & Design Decisions**:
  - Verified Firebase project `pantryai-cee9e` via Firebase MCP (`STANDARD` edition, `europe-west8`, `REALTIME_UPDATES_MODE_ENABLED`, `freeTier: true`); single persistent `onSnapshot` listeners eliminate repeated multi-step `getDoc`/`getDocs` waterfalls and preserve free-tier quota.
  - Adopted Modern Web Guidance patterns (`swipe-to-reveal`, `swipe-to-remove`, `dialog`, `prevent-page-scroll-under-modal-dialog`, `forms`, `performance`) with Safari fallbacks.
  - Scoped shared memory cache to Dispensa and Lista della Spesa per user direction, leaving Spreco, Pasti, Ricettario, and Profilo untouched.
- **Verification Performed**:
  - `npm run typecheck`: Passed (`0 errors`).
  - `npm run lint`: Passed (`0 errors`, 36 pre-existing warnings; down from 43).
  - `npm run genkit:test`: Passed (`6/6` tests across all 10 Genkit flows).
  - `npm run build`: Passed (Webpack + Serwist `/sw.js`, 24/24 routes).
- **Outstanding Notes & Next Steps**:
  - Mobile browser verification and optional Vercel Preview deployment pending user confirmation.

### [2026-12-02 13:55 UTC] — Codebase Grounding Refinements for Dis-Pensa Research & Companion Plan
- **Session / Task**: Apply surgical codebase pointer fixes and architectural advisories to `docs/research/dis-pensa-rea-analysis.md` and `docs/research/pantryai-watch-and-ux-plan.md` following independent verification review.
- **Agent / Author**: `worker_r2_1` (`implementer` / `qa` / `specialist`) via Teamwork Orchestrator
- **Files Modified / Created**:
  - `docs/research/pantryai-watch-and-ux-plan.md`: Corrected Phase A1 to include `lib/firestore/userProfile.ts` (`ALL_APP_SCREENS`) and `lib/firestore/pantries.ts` (`getEffectiveExpiryDate`); corrected Phase A3 to cite `voiceDictationParserFlow` (`lib/genkit/flows.ts:543-553`) for SSRF URL-scheme & 15MB payload limits, `safeAiGenerate` (`lib/genkit/flows.ts:37-60`), and explicit `scripts/test-genkit-flows.mjs` Test 5 coverage on `analyzeReceiptFlow.imageBase64`; updated Phase B2 to cite `lib/firestore/pantries.ts` alongside `lib/firestore/products.ts`, document extracting pure expiry/telemetry helpers into an SDK-agnostic module for `firebase-admin`, and specify tombstone emission across all delete paths (`lib/firestore/products.ts`, `lib/firestore/shoppingList.ts`, `lib/offline/syncManager.ts`, `lib/mcp/tools.ts`).
  - `docs/research/dis-pensa-rea-analysis.md`: Clarified delivered iPhone screenshot pixel dimensions (`600×1304` PNGs from App Store `600x1334bb` URL template) and corrected `findPantryMatch` path to `lib/utils/ingredientMatcher.ts`.
  - `docs/ai/HISTORY.md`: Appended this refinement session entry (`CHANGELOG.md` unchanged as no runtime code was modified).
- **Architectural & Design Decisions**:
  - Preserved strict separation between Client SDK (`lib/firestore/products.ts`) and Server `firebase-admin` Route Handlers by planning an SDK-agnostic shared helper extraction for Phase B2.
  - Kept all `rea-agents@7.0.0` configuration strictly project-local inside `/Users/sabrinauni/Documents/GitHub/PantryAI`.
- **Verification Performed**:
  - `npm run typecheck`: Passed (`0 errors`).
  - `npm run lint`: Passed (`0 errors`, 43 pre-existing warnings).
  - `npm run genkit:test`: Passed (`6/6` tests, all 10 Genkit flows).
  - `./node_modules/.bin/rea --version --json`, `rea doctor --client antigravity --json`, `rea mcp doctor --json`, `rea guided-workflows --json`: Passed (`rea-agents@7.0.0`, `scope: "project"`, `274` tools, `6` prompts).
- **Outstanding Notes & Next Steps**:
  - Ready for Track A (`Phases A1–A4`) or Track B (`Phases B1–B2`) implementation in future sessions.

### [2026-12-02 13:42 UTC] — Project-Local `rea` Setup, Dis-Pensa (`id6827217075`) Analysis, `/grill-me` & `/plan`
- **Session / Task**: Install `https://github.com/morluto/rea` (`rea-agents@7.0.0`) strictly at project scope in PantryAI, analyze Dis/pensa (iOS & Apple Watch) from public online sources via `rea`, formally verify availability of `/grill-me` and `/plan` in `rea`, and produce original `/grill-me` and `/plan` documents for PantryAI UX and Apple Watch support.
- **Agent / Author**: `worker_r1_1` (`implementer` / `qa` / `specialist`) via Teamwork Orchestrator
- **Files Modified / Created**:
  - `package.json` & `package-lock.json`: Added exact `rea-agents@7.0.0` under `devDependencies` (zero runtime dependency impact on Next.js PWA).
  - `.agents/mcp_config.json`: Configured project-scoped Antigravity MCP entry for `rea` via `./node_modules/.bin/rea mcp add --no-global --agent antigravity --json`.
  - `.agents/skills/reverse-engineer-anything/`: Copied project-local `SKILL.md` and 8 `references/*.md` files from `node_modules/rea-agents/skills/reverse-engineer-anything`.
  - `docs/research/dis-pensa-rea-analysis.md`: Original Italian `rea` analysis of Dis/pensa (`id6827217075` v1.1, iOS 17+ & watchOS 10+) citing 6 verified `capture-browser-scenario` Evidence IDs/hashes, iTunes Lookup API, all 12 official screenshots (`Dispensa-01..08`, `Dispensa-Watch-01..04`), explicit unobservable internals, and comparative PantryAI mapping.
  - `docs/research/dis-pensa-grill-me.md`: Documented formal verification confirming `/grill-me` and `/plan` are absent from `rea-agents@7.0.0` (listing the 6 actual `rea` guided workflows), paired with an original adversarial `/grill-me` interrogation for PantryAI.
  - `docs/research/pantryai-watch-and-ux-plan.md`: Original 3-track phased `/plan` (Track A: Web PWA & Genkit UX wins; Track B: `/api/companion/v1/*` scoped delta sync & pairing; Track C: conditional watchOS 10+ MVP gated on Track A/B & Apple Developer criteria).
  - `docs/ai/HISTORY.md`: Appended this session entry (`CHANGELOG.md` unchanged since no runtime app behavior was modified).
- **Architectural & Design Decisions**:
  - Kept `rea-agents@7.0.0` installation, MCP config, and skill strictly scoped inside `/Users/sabrinauni/Documents/GitHub/PantryAI`, leaving `~/.gemini/config/*` and `~/.agents/skills/*` untouched.
  - Applied `rea` `investigate_feature` and `audit_residual_unknowns` workflows to separate directly observed Dis/pensa behaviors from unobservable internals (Watch sync transport, Watch `Casa` write depth, offline merge internals).
  - Structured PantryAI roadmap into decoupled tracks so high-ROI PWA UX improvements (`/oggi`, `analyzeReceiptFlow`, step-by-step cooking mode, recipe/meal-plan -> shopping 1-tap bridge) deliver immediate value before gating any native watchOS Xcode investment.
- **Verification Performed**:
  - `npm run typecheck`: Passed (`0 errors`).
  - `npm run lint`: Passed (`0 errors`, 43 pre-existing warnings).
  - `npm run genkit:test`: Passed (`6/6` tests, all 10 Genkit flows).
  - `./node_modules/.bin/rea --version --json`, `rea doctor --client antigravity --json`, `rea mcp doctor --json`, `rea guided-workflows --json`: Passed (`rea-agents@7.0.0`, `scope: "project"`, `274` tools, `6` prompts).
- **Outstanding Notes & Next Steps**:
  - `CHANGELOG.md` was intentionally left unchanged as only tooling, research, and agent history files were modified.
  - Next implementation sessions may pick up Track A (Phases A1–A4) or Track B (Phases B1–B2) independently following `docs/ai/WORKFLOWS.md`.

### [2026-11-10 19:30 UTC] — Initial Agent Context System & Test Suite Synchronization
- **Session / Task**: Implement a comprehensive, persistent agent context documentation architecture (`docs/ai/`), update root `AGENTS.md` with navigation and continuation protocols, and fix the Genkit test suite assertion discrepancy in `scripts/test-genkit-flows.mjs`.
- **Agent / Author**: Worker 1 (`implementer` / `qa`) via Teamwork Orchestrator
- **Files Modified / Created**:
  - `docs/ai/INDEX.md`: Created master index and routing guide for AI agents, establishing rules of engagement (no full-repo scans).
  - `docs/ai/ARCHITECTURE.md`: Created comprehensive architecture document covering App Router layout shell, guards, Firebase integration, 10 Genkit flows, Gemini Live WebSockets audio engine, MCP server, and 3-tier offline sync.
  - `docs/ai/TECH_STACK.md`: Created exact version matrix (Next 16.2.6, React 19.2.4, Tailwind v4, Genkit 1.39.0, Firebase 12.13/14.1, MCP SDK 1.29.0), Next 16 breaking change rules, and `--webpack` bundler constraints.
  - `docs/ai/DATA_MODELS.md`: Documented Cloud Firestore collections (`/users`, `/pantries`, `/products`, `/shoppingListItems`) and subcollections, TypeScript types, effective expiration computation rules, and IndexedDB schema.
  - `docs/ai/CONVENTIONS.md`: Documented Next.js 16/React 19 conventions, server actions, effect safety rules, Tailwind v4 guidelines, and Conventional Commits standards.
  - `docs/ai/WORKFLOWS.md`: Authored step-by-step playbooks for feature development, adding Genkit flows, adding MCP tools, adding pages, and inventory mutations.
  - `docs/ai/TESTING_AND_QUALITY.md`: Documented verification commands, type checking, ESLint config, Genkit test suite details, and quality gates.
  - `docs/ai/QUICK_REFERENCE.md`: Created condensed cheat sheet of file paths, exports, schemas, and commands.
  - `docs/ai/HISTORY.md`: Created persistent chronological history log with continuation template and inaugural session record.
  - `AGENTS.md`: Updated root agent rules: preserved verbatim the Next.js 16 breaking changes warning, added prominent agent context pointers, and documented the continuation protocol.
  - `scripts/test-genkit-flows.mjs`: Synchronized test runner with recent Genkit additions: imported `detectMemoryPrinciplesFlow`, registered it in the test flow array, updated expected flow count and `GENKIT_FLOWS_MANIFEST` assertions to 10, and added edge-case testing for empty/short inputs.
- **Architectural & Design Decisions**:
  - Located agent documentation under `docs/ai/` rather than a hidden dot-directory (`.agents/context/`) to ensure full visibility, colocation with `docs/architecture/`, and complete isolation from temporary `.agents/teamwork/` metadata.
  - Maintained the existing Next.js 16 breaking warning block at the top of `AGENTS.md` verbatim inside `<!-- BEGIN:nextjs-agent-rules -->` ... `<!-- END:nextjs-agent-rules -->` tags as mandated by repository policy.
  - Confirmed `.gitignore` trap (`*context.md`): explicitly selected uppercase functional filenames (`INDEX.md`, `ARCHITECTURE.md`, `HISTORY.md`, etc.) to prevent accidental file exclusion.
- **Verification Performed**:
  - `npm run typecheck`: Passed cleanly (`0 errors`).
  - `npm run lint`: Passed (`0 errors, 43 warnings`).
  - `npm run genkit:test`: Passed (`6/6 passed, 0 failed` across all 10 registered flows).
- **Outstanding Notes & Next Steps**:
  - All 10 Genkit flows are now fully cataloged and tested.
  - Future sessions must append new modification entries to this log file upon completing tasks.
