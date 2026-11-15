# ⚡ PantryAI — Quick Reference & Cheat Sheet

A condensed, high-density reference sheet for rapid lookup during development sessions.

---

## 1. Top File Paths Map

| Subsystem | Key File Path | Purpose |
|---|---|---|
| **App Shell & Guard** | `app/(app)/AppGuard.tsx` | Route protection, auth listener, pantry selection |
| **Adaptive Layout** | `app/(app)/AppLayoutShell.tsx` | Desktop sidebar vs Mobile bottom nav, docked Copilot |
| **Client Firebase** | `lib/firebase.ts` | Firestore persistent multi-tab cache & Google Auth |
| **Server Admin** | `lib/firebase-admin.ts` | Server Firestore, FCM push multicast, service account |
| **Genkit Flows** | `lib/genkit/flows.ts` | 10 typed Genkit flows, schemas, prompt definitions |
| **Genkit Manifest** | `lib/genkit/manifest.ts` | Metadata catalog for all Genkit flows |
| **Genkit Actions** | `lib/genkit/genkit.ts` | `"use server"` action entry points for frontend |
| **Live Voice** | `lib/audio/geminiLiveClient.ts` | Bidirectional Gemini Live Multimodal WebSocket client |
| **MCP Server HTTP** | `app/api/mcp/route.ts` | JSON-RPC 2.0 / SSE MCP server route |
| **MCP Tools** | `lib/mcp/tools.ts` | 28+ MCP tool schemas and execution switch-case |
| **Offline DB** | `lib/offline/indexedDb.ts` | IndexedDB `PantryAIOfflineDB` wrapper |
| **Offline Sync** | `lib/offline/syncManager.ts` | Mutation queue, replay logic, DOM custom events |
| **Service Worker** | `app/sw.ts` | Serwist PWA service worker with asset and image caching |
| **Security Rules** | `firestoreCLI/firestore.rules` | Production RBAC rules for Cloud Firestore |

---

## 2. Common CLI Commands

```bash
# Typecheck
npm run typecheck

# Lint
npm run lint

# AI Flow Test Suite
npm run genkit:test

# Standard Dev Server (0.0.0.0:3000)
npm run dev

# HTTPS Dev Server (Required for Camera/Mic on Mobile LAN)
npm run dev:https

# Production Build (Serwist + Webpack)
npm run build

# Genkit Dev UI Dashboard
npm run genkit:ui

# Local MCP Server (Stdio)
node scripts/mcp-server.mjs
```

---

## 3. Key TypeScript Interfaces

- `Product`: `types/firestore/productType.ts` (`productId`, `productQuantity`, `expiryDateProduct`, `isFrozen`, `productOpenedExpiryAt`)
- `Pantry`: `types/firestore/pantryType.ts` (`pantryId`, `pantryName`, `pantryOwnerId`, `pantryMembers`, `pantryInviteCode`)
- `UserProfile`: `types/firestore/userProfileType.ts` (`userId`, `userProfilePantryIds`, `userProfileCurrentPantryId`, `mcpToken`)
- `ShoppingListItem`: `types/firestore/shoppingListItemType.ts` (`listItemId`, `listItemStatus`: `"toBuy"|"reserved"|"purchased"`)
- `AtomicMemoryPrinciple`: `types/firestore/userMemoryType.ts` (`id`, `text`, `category`, `source`, `isActive`)
- `WeeklyMealPlan`: `types/firestore/mealPlanType.ts` (`weekId`, `startDate`, `days`: 4 slots per day)

---

## 4. Genkit Flows Catalog (10 Flows)

| Flow Identifier | Category | Primary Model |
|---|---|---|
| `analyzeImageProductsFlow` | Vision | `gemini-3.1-flash-lite` |
| `voiceDictationParserFlow` | Voice | `gemini-3.1-flash-lite` |
| `pantryCopilotFlow` | Assistant | `gemini-3.1-flash-lite` |
| `recipeExpirationFlow` | Recipes | `gemini-3.1-flash-lite` |
| `recipeFromIngredientsFlow` | Recipes | `gemini-3.1-flash-lite` |
| `recipeChatbotFlow` | Chat | `gemini-3.1-flash-lite` |
| `antiWasteWeeklyPlanFlow` | Planning | `gemini-3.1-flash-lite` |
| `singleMealSuggestionFlow` | Planning | `gemini-3.1-flash-lite` |
| `extractStructuredRecipeFlow` | Parsing | `gemini-3.1-flash-lite` |
| `detectMemoryPrinciplesFlow` | Memory | `gemini-3.1-flash-lite` |

---

## 5. Expiration Derivation Rules

```typescript
// Effective Expiry Formula:
if (product.isFrozen) {
  effectiveExpiry = product.productFrozenExpiryAt || (product.productFrozenAt + 3 months);
} else if (product.productOpenedExpiryAt && product.expiryDateProduct) {
  effectiveExpiry = min(product.productOpenedExpiryAt, product.expiryDateProduct);
} else {
  effectiveExpiry = product.productOpenedExpiryAt || product.expiryDateProduct;
}
```
- Consuming an item within 3 days of expiration upgrades waste telemetry from `'consumed'` to `'rescued'`.
