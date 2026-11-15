# 🧪 PantryAI — Testing, Quality Assurance & Verification

This document details the testing toolchain, verification commands, AI flow test specifications, and quality gates enforced in PantryAI.

---

## 1. Automated Verification Commands

| Command | Tool / Runner | Target / Scope | Expected Result |
|---|---|---|---|
| `npm run typecheck` | `tsc --noEmit` | Whole codebase TypeScript verification | `0 errors` (Strict mode) |
| `npm run lint` | `eslint` (Flat Config) | Next.js core web vitals and TypeScript rules | `0 errors` |
| `npm run genkit:test` | `tsx scripts/test-genkit-flows.mjs` | Genkit flow schemas, SSRF defenses, edge cases | `6/6 tests passed` (10 flows) |

---

## 2. Genkit AI Flow Test Suite (`scripts/test-genkit-flows.mjs`)

The test suite validates the AI layer without requiring live Gemini API tokens by exercising mock schemas, edge-case handlers, and defensive input guards:

### 2.1 Flow Registration & Manifest Synchronization
- **Test 1**: Verifies all 10 flows are exported functions:
  `analyzeImageProductsFlow`, `voiceDictationParserFlow`, `pantryCopilotFlow`, `recipeChatbotFlow`, `recipeExpirationFlow`, `recipeFromIngredientsFlow`, `antiWasteWeeklyPlanFlow`, `singleMealSuggestionFlow`, `extractStructuredRecipeFlow`, `detectMemoryPrinciplesFlow`.
- **Test 2**: Asserts `GENKIT_FLOWS_MANIFEST` length matches flow count (`10`) and ensures all client surface metadata is populated.

### 2.2 Robust JSON Extraction
- **Test 3**: Tests `extractJsonFromResponse` against:
  - Clean JSON objects and arrays.
  - Markdown-fenced JSON (```` ```json ... ``` ````).
  - Preambles before and text commentary after JSON blocks.
  - LLM trailing commas in objects (`{ "a": 1, }`) and arrays (`[ 1, 2, ]`).
  - Edge cases with curly braces in preambles preceding arrays.

### 2.3 Edge Case & Empty Input Resilience
- **Test 4**: Executes each flow with empty strings, empty arrays, or whitespace to ensure zero uncaught crashes and verifies safe default return objects (e.g. `{ facts: [] }`, `null`, or fallback guidance strings).

### 2.4 SSRF & DoS Defenses
- **Test 5**: Validates `voiceDictationParserFlow`:
  - Blocks `http://` and `https://` URLs in `audioBase64`.
  - Blocks `file://` scheme path traversal attempts.
  - Rejects payloads exceeding 15MB.

### 2.5 Live Voice Context Helpers
- **Test 6**: Validates `buildLiveChefPantryContext` against empty pantries, mixed expiration dates, and formatting invariants.

---

## 3. Local Development & HTTPS Testing

Certain features require specialized dev server configurations:

### 3.1 Standard Dev Server
```bash
npm run dev
# Binds to 0.0.0.0:3000 using Webpack
```

### 3.2 HTTPS Dev Server for Mobile Testing
```bash
npm run dev:https
# Starts Next.js with self-signed SSL certificates from certificates/
```
**Why HTTPS is Required**:
- **Camera Access (`html5-qrcode`)**: Mobile browsers strictly disable `navigator.mediaDevices.getUserMedia` on non-localhost HTTP connections.
- **Microphone Access (`Web Audio API`)**: Gemini Live voice streaming requires secure contexts on LAN devices.
- **PWA Service Worker (`Serwist`)**: Service workers cannot be registered on remote HTTP hosts.

---

## 4. Quality Gates for AI Agents

Before submitting any code changes or completing a chat session, agents must verify:

1. **Static Analysis**: `npm run typecheck` passes with zero errors.
2. **Linting**: `npm run lint` passes with zero errors.
3. **AI Suite**: `npm run genkit:test` passes all tests.
4. **No Regressions**: Existing business rules and type signatures must not be deleted or bypassed.
5. **Session Log**: Record all actions in [`docs/ai/HISTORY.md`](./HISTORY.md).
